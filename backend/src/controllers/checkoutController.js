import crypto from "crypto";
import CheckoutSettings from "../models/CheckoutSettings.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import { NIGERIA_STATES } from "../utils/nigeriaStates.js";
import { activeDomainFor } from "./domainController.js";
import { optionStock } from "../utils/variantStock.js";
import { storeClosedInfo } from "../utils/storeStatus.js";
import {
  platformFeeRate,
  passPaystackFee,
  splitPayment,
  deliveryQuote,
  applyCoupon,
  listBanks,
  resolveAccount,
  upsertSubaccount,
  initializeTransaction,
  markOrderPaid,
  notifyCustomerStatus,
  normalizePhone,
  restoreOrderStock,
} from "../services/checkoutService.js";

const getOrCreateSettings = async (userId) => {
  let s = await CheckoutSettings.findOne({ user: userId });
  if (!s) s = await CheckoutSettings.create({ user: userId });
  return s;
};

const isReady = (s) =>
  !!(s?.payout?.subaccountCode && (s.pickupEnabled || s.deliveryEnabled || s.parkPickupEnabled));

const money = (v) => {
  if (v === "" || v === null || v === undefined) return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new AppError("Fees must be zero or more", 400);
  return Math.round(n);
};

//  OWNER: settings
export const getCheckoutSettings = asyncHandler(async (req, res) => {
  const s = await getOrCreateSettings(req.user._id);
  res.json({
    success: true,
    settings: s,
    ready: isReady(s),
    states: NIGERIA_STATES,
    feePercent: platformFeeRate(req.user.plan) * 100,
  });
});

export const updateCheckoutSettings = asyncHandler(async (req, res) => {
  const s = await getOrCreateSettings(req.user._id);
  const b = req.body;

  if (b.storeState !== undefined) {
    if (b.storeState && !NIGERIA_STATES.includes(b.storeState)) throw new AppError("Invalid state", 400);
    s.storeState = b.storeState;
  }
  if (b.storeCity !== undefined) s.storeCity = String(b.storeCity).trim();
  if (b.pickupEnabled !== undefined) s.pickupEnabled = !!b.pickupEnabled;
  if (b.pickupAddress !== undefined) s.pickupAddress = String(b.pickupAddress).trim();
  if (b.deliveryEnabled !== undefined) s.deliveryEnabled = !!b.deliveryEnabled;
  if (b.sameCityFee !== undefined) s.sameCityFee = money(b.sameCityFee);
  if (b.sameStateFee !== undefined) s.sameStateFee = money(b.sameStateFee);
  if (b.otherStatesFee !== undefined) s.otherStatesFee = money(b.otherStatesFee);
  if (b.deliverOtherStates !== undefined) s.deliverOtherStates = !!b.deliverOtherStates;
  if (b.parkPickupEnabled !== undefined) s.parkPickupEnabled = !!b.parkPickupEnabled;
  if (b.parkPickupFee !== undefined) s.parkPickupFee = money(b.parkPickupFee);
  if (b.payRiderEnabled !== undefined) s.payRiderEnabled = !!b.payRiderEnabled;
  if (b.remindUnpaid !== undefined) s.remindUnpaid = !!b.remindUnpaid;
  if (["customer", "owner"].includes(b.feePayer)) s.feePayer = b.feePayer;
  if (["customer", "owner"].includes(b.commissionPayer)) s.commissionPayer = b.commissionPayer;
  if (b.freeDeliveryAbove !== undefined) {
    s.freeDeliveryAbove = b.freeDeliveryAbove ? money(b.freeDeliveryAbove) : null;
  }
  if (Array.isArray(b.stateFees)) {
    const seen = new Set();
    s.stateFees = b.stateFees
      .filter((x) => x?.state && NIGERIA_STATES.includes(x.state) && !seen.has(x.state) && seen.add(x.state))
      .map((x) => ({ state: x.state, fee: money(x.fee) }));
  }

  if (s.deliveryEnabled && (!s.storeState || !s.storeCity)) {
    throw new AppError("Set your store's state and city to offer delivery", 400);
  }
  if (s.pickupEnabled && !s.pickupAddress) {
    throw new AppError("Add a pickup address, or turn pickup off", 400);
  }
  if (s.parkPickupEnabled && !s.storeState) {
    throw new AppError("Set your store's state to offer park pickup", 400);
  }
  if (!s.pickupEnabled && !s.deliveryEnabled && !s.parkPickupEnabled) {
    throw new AppError("Turn on at least one: pickup, home delivery or park pickup", 400);
  }

  await s.save();
  res.json({ success: true, settings: s, ready: isReady(s) });
});

//  OWNER: payout account
export const getBanks = asyncHandler(async (req, res) => {
  const banks = await listBanks();
  res.json({ success: true, banks });
});

export const resolveBankAccount = asyncHandler(async (req, res) => {
  const { accountNumber, bankCode } = req.body;
  if (!/^\d{10}$/.test(accountNumber || "")) throw new AppError("Account number must be 10 digits", 400);
  if (!bankCode) throw new AppError("Select your bank", 400);
  try {
    const accountName = await resolveAccount(accountNumber, bankCode);
    if (!accountName) throw new Error();
    res.json({ success: true, accountName });
  } catch {
    throw new AppError("Couldn't verify this account. Check the number and bank.", 400);
  }
});

export const savePayoutAccount = asyncHandler(async (req, res) => {
  const { accountNumber, bankCode, bankName } = req.body;
  if (!/^\d{10}$/.test(accountNumber || "")) throw new AppError("Account number must be 10 digits", 400);
  if (!bankCode) throw new AppError("Select your bank", 400);

  let accountName;
  try {
    accountName = await resolveAccount(accountNumber, bankCode);
  } catch {
    accountName = null;
  }
  if (!accountName) throw new AppError("Couldn't verify this account. Check the number and bank.", 400);

  const s = await getOrCreateSettings(req.user._id);
  const businessName =
    req.user.businessName || `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || "Trackeet store";

  let subaccountCode;
  try {
    subaccountCode = await upsertSubaccount({
      existingCode: s.payout?.subaccountCode,
      businessName,
      bankCode,
      accountNumber,
    });
  } catch (e) {
    console.error("Paystack subaccount error:", e.response?.data || e.message);
    throw new AppError(e.response?.data?.message || "Couldn't save payout account. Try again.", 400);
  }

  s.payout = { bankCode, bankName: bankName || "", accountNumber, accountName, subaccountCode };
  await s.save();
  res.json({ success: true, settings: s, ready: isReady(s) });
});

//  PUBLIC: options shown at checkout
export const getCheckoutOptions = asyncHandler(async (req, res) => {
  const owner = await User.findOne({ storeName: req.params.storeName, storeActive: true }).select("_id");
  if (!owner) throw new AppError("Store not found", 404);
  const s = await CheckoutSettings.findOne({ user: owner._id });
  if (!isReady(s)) return res.json({ success: true, enabled: false });

  res.json({
    success: true,
    enabled: true,
    options: {
      storeState: s.storeState,
      storeCity: s.storeCity,
      pickupEnabled: s.pickupEnabled,
      pickupAddress: s.pickupAddress,
      deliveryEnabled: s.deliveryEnabled,
      sameCityFee: s.sameCityFee,
      sameStateFee: s.sameStateFee,
      otherStatesFee: s.otherStatesFee,
      deliverOtherStates: s.deliverOtherStates,
      stateFees: s.stateFees,
      freeDeliveryAbove: s.freeDeliveryAbove,
      parkPickupEnabled: !!s.parkPickupEnabled,
      parkPickupFee: s.parkPickupFee || 0,
      payRiderEnabled: !!s.payRiderEnabled,
      feePayer: s.feePayer || "customer",
      commissionPayer: s.commissionPayer || "owner",
      commissionRate: platformFeeRate((await User.findById(owner._id).select("plan"))?.plan),
    },
  });
});

//  PUBLIC: start Paystack checkout
export const initializeCheckout = asyncHandler(async (req, res) => {
  const { storeName } = req.params;
  const { items = [], customer = {}, delivery = {}, couponCode, note } = req.body;

  const owner = await User.findOne({ storeName, storeActive: true });
  if (!owner) throw new AppError("Store not found", 404);
  if (storeClosedInfo(owner)) {
    throw new AppError("This store is closed right now. Please check back later.", 400);
  }
  const s = await CheckoutSettings.findOne({ user: owner._id });
  if (!isReady(s)) throw new AppError("This store doesn't accept online payment yet", 400);

  // Customer details
  const name = String(customer.name || "").trim();
  const phone = normalizePhone(customer.phone);
  const email = String(customer.email || "").trim().toLowerCase();
  if (!name) throw new AppError("Enter your name", 400);
  if (!/^234\d{10}$/.test(phone)) throw new AppError("Enter a valid Nigerian phone number", 400);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new AppError("Enter a valid email for your receipt", 400);
  const method = ["pickup", "park"].includes(delivery.method) ? delivery.method : "delivery";
  delivery.method = method;
  if (method === "delivery" && !String(delivery.address || "").trim()) {
    throw new AppError("Enter your delivery address", 400);
  }
  if (method === "park" && !String(delivery.parkName || "").trim()) {
    throw new AppError("Enter the park or terminal you'll collect from", 400);
  }
  if (!Array.isArray(items) || !items.length) throw new AppError("Your cart is empty", 400);

  // Prices always come from the database, never the browser
  const ids = items.map((i) => i.productId).filter(Boolean);
  const products = await Product.find({ _id: { $in: ids }, user: owner._id, isActive: true });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const orderItems = [];
  for (const it of items) {
    const p = byId.get(String(it.productId));
    if (!p) throw new AppError("One of the items is no longer available", 400);
    const qty = Math.max(1, Math.min(100, parseInt(it.quantity, 10) || 1));
    if (!p.inStock) throw new AppError(`${p.name} is out of stock`, 400);
    if (p.stockCount !== null && p.stockCount !== undefined && qty > p.stockCount) {
      throw new AppError(`Only ${p.stockCount} ${p.name} left in stock`, 400);
    }
    const variants =
      it.variants && typeof it.variants === "object"
        ? Object.fromEntries(Object.entries(it.variants).filter(([, v]) => v))
        : {};
    orderItems.push({
      product: p._id,
      name: p.name,
      price: Math.round(p.price),
      quantity: qty,
      total: Math.round(p.price) * qty,
      image: p.images?.[0],
      attributes: variants,
    });
  }

  // Same product in several cart lines (e.g. two sizes): check the totals too
  const perProduct = new Map();
  const perOption = new Map();
  for (const it of orderItems) {
    const p = byId.get(String(it.product));
    const pid = String(p._id);
    perProduct.set(pid, (perProduct.get(pid) || 0) + it.quantity);

    const os = optionStock(p, it.attributes);
    if (os) {
      if (os.idx === -1) throw new AppError(`Please choose a ${os.group} for ${p.name}`, 400);
      const key = `${pid}|${os.idx}`;
      const want = (perOption.get(key) || 0) + it.quantity;
      perOption.set(key, want);
      if (want > os.left) {
        throw new AppError(
          os.left > 0
            ? `Only ${os.left} left in ${os.group} ${os.option} — ${p.name}`
            : `${p.name}: ${os.group} ${os.option} is sold out`,
          400,
        );
      }
    }
  }
  for (const [pid, want] of perProduct) {
    const p = byId.get(pid);
    if (p.stockCount !== null && p.stockCount !== undefined && want > p.stockCount) {
      throw new AppError(`Only ${p.stockCount} ${p.name} left in stock`, 400);
    }
  }

  const subtotal = orderItems.reduce((sum, i) => sum + i.total, 0);

  let discount = 0;
  let appliedCode = null;
  try {
    ({ discount, couponCode: appliedCode } = await applyCoupon(owner._id, couponCode, subtotal));
  } catch (e) {
    throw new AppError(e.message, 400);
  }

  let quote;
  try {
    quote = deliveryQuote(s, delivery, subtotal - discount);
  } catch (e) {
    throw new AppError(e.message, 400);
  }

  // Pay rider: the delivery fee is paid in cash on delivery, so it stays out of Paystack and commission
  const riderFee =
    method === "delivery" && s.payRiderEnabled && delivery.payRider && quote.fee > 0 ? quote.fee : 0;
  const paidDeliveryFee = quote.fee - riderFee;
  const amountDue = subtotal - discount + paidDeliveryFee; // goods + delivery paid online
  if (amountDue < 100) throw new AppError("Order total is too small for online payment", 400);
  const platformFee = Math.round(amountDue * platformFeeRate(owner.plan));
  const { grandTotal, processingFee, vendorAmount } = splitPayment(amountDue, platformFee, s);

  const reference = `TRKO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const orderNumber = `ORD-${Date.now().toString(36).toUpperCase().slice(-6)}${crypto.randomBytes(1).toString("hex").toUpperCase()}`;

  const order = await Order.create({
    user: owner._id,
    orderNumber,
    customerName: name,
    customerPhone: phone,
    customerEmail: email,
    items: orderItems,
    discount,
    couponCode: appliedCode,
    deliveryFee: paidDeliveryFee,
    riderFee,
    deliveryMethod: method,
    deliveryState: method === "pickup" ? "" : delivery.state,
    deliveryZone: method === "delivery" ? delivery.zone || "" : "",
    deliveryLabel: quote.label,
    parkName: method === "park" ? String(delivery.parkName).trim().slice(0, 120) : "",
    deliveryAddress:
      method === "pickup"
        ? s.pickupAddress
        : method === "park"
          ? [delivery.parkName, delivery.city, delivery.state].map((x) => String(x || "").trim()).filter(Boolean).join(", ")
          : [delivery.address, delivery.city].filter(Boolean).join(", "),
    deliveryNote: [delivery.landmark ? `Landmark: ${delivery.landmark}` : "", note || ""].filter(Boolean).join(" — "),
    processingFee,
    platformFee,
    vendorAmount,
    grandTotal,
    paystackRef: reference,
    paymentMethod: "paystack",
    source: "storefront",
    status: "pending",
  });

  const storeDomain = await activeDomainFor(owner._id);
  const site = storeDomain
    ? `https://${storeDomain}`
    : (process.env.FRONTEND_URL || "https://gettrackeet.com").split(",")[0].trim().replace(/\/$/, "");

  let tx;
  try {
    tx = await initializeTransaction({
      email,
      amount: grandTotal * 100, // kobo
      reference,
      currency: "NGN",
      subaccount: s.payout.subaccountCode,
      transaction_charge: (grandTotal - vendorAmount) * 100, // everything except the owner's share
      bearer: "account",
      callback_url: storeDomain
        ? `${site}/order/${reference}`
        : `${site}/store/${storeName}/order/${reference}`,
      metadata: {
        type: "store_order",
        orderId: String(order._id),
        storeName,
        custom_fields: [
          { display_name: "Store", variable_name: "store", value: owner.businessName || storeName },
          { display_name: "Order", variable_name: "order", value: orderNumber },
        ],
      },
    });
  } catch (e) {
    console.error("Paystack initialize error:", e.response?.data || e.message);
    await Order.deleteOne({ _id: order._id });
    throw new AppError("Couldn't start payment. Please try again.", 502);
  }

  res.json({ success: true, authorizationUrl: tx.authorization_url, reference });
});

//  PUBLIC: confirm payment (called by the order page after Paystack)
export const verifyCheckout = asyncHandler(async (req, res) => {
  let order = await Order.findOne({
    $or: [{ paystackRef: req.params.reference }, { paystackRefs: req.params.reference }],
  });
  if (!order) throw new AppError("Order not found", 404);
  try {
    order = (await markOrderPaid(req.params.reference)) || order;
    if (order.paymentStatus !== "paid" && order.paystackRef !== req.params.reference) {
      order = (await markOrderPaid(order.paystackRef)) || order;
    }
  } catch (e) {
    console.error("Verify error:", e.response?.data || e.message);
  }
  const owner = await User.findById(order.user).select("businessName storeName phone plan metaPixelId");

  res.json({
    success: true,
    paid: order.paymentStatus === "paid",
    expired: order.paymentStatus !== "paid" && (!!order.abandonedAt || order.status === "cancelled"),
    order: {
      orderNumber: order.orderNumber,
      status: order.status,
      items: order.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        total: i.total,
        image: i.image,
        attributes: i.attributes,
      })),
      subtotal: order.subtotal,
      discount: order.discount,
      deliveryFee: order.deliveryFee,
      deliveryLabel: order.deliveryLabel,
      deliveryMethod: order.deliveryMethod,
      deliveryAddress: order.deliveryAddress,
      riderFee: order.riderFee || 0,
      waybillNumber: order.waybillNumber || "",
      courier: order.courier || "",
      driverPhone: order.driverPhone || "",
      processingFee: order.processingFee,
      grandTotal: order.grandTotal,
      customerName: order.customerName,
      paymentDate: order.paymentDate,
      shippedAt: order.shippedAt,
      deliveredAt: order.deliveredAt,
      statusHistory: order.statusHistory || [],
    },
    store: {
      name: owner?.businessName,
      storeName: owner?.storeName,
      metaPixelId: owner?.plan && owner.plan !== "free" ? owner.metaPixelId || "" : "",
    },
  });
});

//  PUBLIC: start a fresh Paystack payment for an unpaid order (from the reminder link)
export const resumeCheckout = asyncHandler(async (req, res) => {
  const ref = req.params.reference;
  const order = await Order.findOne({ $or: [{ paystackRef: ref }, { paystackRefs: ref }] });
  if (!order) throw new AppError("Order not found", 404);
  if (order.paymentStatus === "paid") return res.json({ success: true, paid: true });
  if (order.abandonedAt || order.status !== "pending") {
    throw new AppError("This order has expired. Please order again from the store.", 400);
  }

  // Paid on the old link but not confirmed yet?
  const fresh = await markOrderPaid(order.paystackRef).catch(() => null);
  if (fresh?.paymentStatus === "paid") return res.json({ success: true, paid: true });

  const owner = await User.findOne({ _id: order.user, storeActive: true }).select(
    "storeName businessName storeClosed storeClosedReason storeClosedMessage storeReopenAt",
  );
  if (!owner) throw new AppError("This store is not available", 404);
  if (storeClosedInfo(owner)) {
    throw new AppError("This store is closed right now. Please check back later.", 400);
  }
  const s = await CheckoutSettings.findOne({ user: order.user });
  if (!isReady(s)) throw new AppError("This store doesn't accept online payment right now", 400);

  // Make sure everything is still available (price stays what the customer saw)
  for (const item of order.items) {
    const p = item.product ? await Product.findById(item.product).select("isActive inStock stockCount name variants comboGroups comboStock") : null;
    if (!p || !p.isActive || !p.inStock) throw new AppError(`${item.name} is no longer available`, 400);
    if (p.stockCount !== null && p.stockCount !== undefined && item.quantity > p.stockCount) {
      throw new AppError(`Only ${p.stockCount} ${item.name} left in stock`, 400);
    }
    const os = optionStock(p, item.attributes);
    if (os && (os.idx === -1 || item.quantity > os.left)) {
      throw new AppError(
        `${item.name}${os.option ? ` (${os.group} ${os.option})` : ""} is no longer available in that quantity`,
        400,
      );
    }
  }

  const newRef = `TRKO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const storeDomain = await activeDomainFor(order.user);
  const site = storeDomain
    ? `https://${storeDomain}`
    : (process.env.FRONTEND_URL || "https://gettrackeet.com").split(",")[0].trim().replace(/\/$/, "");

  let tx;
  try {
    tx = await initializeTransaction({
      email: order.customerEmail,
      amount: order.grandTotal * 100,
      reference: newRef,
      currency: "NGN",
      subaccount: s.payout.subaccountCode,
      transaction_charge: (order.grandTotal - order.vendorAmount) * 100,
      bearer: "account",
      callback_url: storeDomain ? `${site}/order/${newRef}` : `${site}/store/${owner.storeName}/order/${newRef}`,
      metadata: { type: "store_order", orderId: String(order._id), storeName: owner.storeName },
    });
  } catch (e) {
    console.error("Paystack resume error:", e.response?.data || e.message);
    throw new AppError("Couldn't start payment. Please try again.", 502);
  }

  // Keep the old reference too, so a late payment on it is still matched
  await Order.updateOne(
    { _id: order._id },
    { $set: { paystackRef: newRef }, $addToSet: { paystackRefs: order.paystackRef } },
  );

  res.json({ success: true, authorizationUrl: tx.authorization_url, reference: newRef });
});

//  OWNER: orders
export const getStoreOrders = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const q = { user: req.user._id, source: "storefront", paymentMethod: "paystack", paymentStatus: "paid" };
  if (status && status !== "all") q.status = status;
  const orders = await Order.find(q).sort({ createdAt: -1 }).limit(200);

  const paid = await Order.find({ user: req.user._id, paymentMethod: "paystack", paymentStatus: "paid" })
    .select("vendorAmount status");
  const stats = {
    total: paid.length,
    open: paid.filter((o) => !["delivered", "cancelled"].includes(o.status)).length,
    earned: paid.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + (o.vendorAmount || 0), 0),
  };
  res.json({ success: true, orders, stats });
});

const NEXT_STATUSES = ["processing", "ready", "shipped", "delivered", "cancelled"];

export const updateStoreOrderStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!NEXT_STATUSES.includes(status)) throw new AppError("Invalid status", 400);
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) throw new AppError("Order not found", 404);
  if (order.paymentStatus !== "paid") throw new AppError("This order hasn't been paid", 400);
  if (["delivered", "cancelled"].includes(order.status)) {
    throw new AppError(`This order is already ${order.status}`, 400);
  }
  if (status === "ready" && order.deliveryMethod !== "pickup") {
    throw new AppError("'Ready for pickup' is only for pickup orders", 400);
  }
  if (status === "shipped" && order.deliveryMethod === "pickup") {
    throw new AppError("Pickup orders can't be shipped", 400);
  }

  order.status = status;
  order.statusHistory.push({ status, at: new Date() });
  if (status === "shipped" && order.deliveryMethod === "park") {
    const waybill = String(req.body.waybillNumber || "").trim();
    const driverPhone = String(req.body.driverPhone || "").replace(/[^\d+]/g, "");
    if (!waybill && driverPhone.replace(/\D/g, "").length < 10) {
      throw new AppError("Add the waybill number or the driver's phone number", 400);
    }
    order.waybillNumber = waybill.slice(0, 60);
    order.courier = String(req.body.courier || "").trim().slice(0, 60);
    order.driverPhone = driverPhone.slice(0, 20);
  }
  if (status === "shipped") order.shippedAt = new Date();
  if (status === "delivered") order.deliveredAt = new Date();
  await order.save();

  notifyCustomerStatus(order, status).catch(() => {});
  if (status === "cancelled") {
    restoreOrderStock(order._id).catch((e) => console.error("Restore stock failed:", e.message));
  }
  res.json({ success: true, order });
});