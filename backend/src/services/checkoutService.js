import axios from "axios";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import StoreCoupon from "../models/StoreCoupon.js";
import WhatsAppSettings from "../models/WhatsAppSettings.js";
import { createNotification } from "../utils/createNotification.js";
import { activeDomainFor } from "../controllers/domainController.js";
import { checkLowStock } from "./stockAlertService.js";
import { optionStock } from "../utils/variantStock.js";
import { triggerWebhook } from "./webhookService.js"

export const PLATFORM_FEE_RATE = 0.005; // Free plan: 0.5% per sale
export const PAID_PLAN_FEE_RATE = 0.002; // Starter, Business, Enterprise: 0.2%
export const platformFeeRate = (plan) =>
  !plan || plan === "free" ? PLATFORM_FEE_RATE : PAID_PLAN_FEE_RATE;

const paystack = axios.create({
  baseURL: "https://api.paystack.co",
  timeout: 20000,
});
paystack.interceptors.request.use((config) => {
  config.headers.Authorization = `Bearer ${process.env.PAYSTACK_SECRET_KEY}`;
  return config;
});

export const fmtN = (n) => "₦" + Math.round(n || 0).toLocaleString("en-NG");

// Look-alike hyphens so WhatsApp doesn't turn TRK-2026-0012 into a phone link
const noLink = (s = "") => String(s).replace(/-/g, "\u2011");

// Link where the customer can follow their order (store's own domain if it has one)
export const orderTrackUrl = async (order) => {
  if (!order?.paystackRef) return "";
  const domain = await activeDomainFor(order.user);
  if (domain) return `https://${domain}/order/${order.paystackRef}`;
  const owner = await User.findById(order.user).select("storeName");
  const site = (process.env.FRONTEND_URL || "https://gettrackeet.com").split(",")[0].trim().replace(/\/$/, "");
  return owner?.storeName ? `${site}/store/${owner.storeName}/order/${order.paystackRef}` : "";
};

export const normalizePhone = (phone = "") => {
  const d = String(phone).replace(/\D/g, "");
  if (d.startsWith("234")) return d;
  if (d.startsWith("0")) return "234" + d.slice(1);
  return d;
};

//  Paystack fee passed to the customer
// Local: 1.5% + ₦100 (₦100 waived under ₦2,500), capped at ₦2,000
export const passPaystackFee = (amount) => {
  const rate = 0.015;
  const cap = 2000;
  const gross = (flat) => Math.ceil((amount + flat) / (1 - rate));
  let total = gross(0);
  if (total >= 2500) total = gross(100);
  if (total - amount > cap) total = amount + cap;
  return { total, fee: total - amount };
};

// Who pays what. amountDue = goods + delivery paid online
export const splitPayment = (amountDue, platformFee, settings) => {
  const customerPaysCommission = settings.commissionPayer === "customer";
  const base = amountDue + (customerPaysCommission ? platformFee : 0);
  let vendorAmount = amountDue - (customerPaysCommission ? 0 : platformFee);
  let grandTotal = base;

  if (settings.feePayer === "owner") {
    const paystackFee = Math.min(2000, Math.ceil(base * 0.015 + (base >= 2500 ? 100 : 0)));
    vendorAmount -= paystackFee;
  } else {
    grandTotal = passPaystackFee(base).total;
  }

  // processingFee = everything added on top for the customer
  return { grandTotal, processingFee: grandTotal - amountDue, vendorAmount };
};

//  Delivery fee for a checkout
export const deliveryQuote = (settings, delivery = {}, subtotal = 0) => {
  const { method, state, zone } = delivery;

  if (method === "pickup") {
    if (!settings.pickupEnabled) throw new Error("Pickup is not available for this store");
    return { fee: 0, label: "Pickup (free)" };
  }

  if (!state) throw new Error("Please select your state");
  const sameState = !!settings.storeState && state === settings.storeState;
  const free = (label) =>
    settings.freeDeliveryAbove && subtotal >= settings.freeDeliveryAbove ? { fee: 0, label: `${label} (free)` } : null;

  // Park pickup (waybill) — other states only
  if (method === "park") {
    if (!settings.parkPickupEnabled) throw new Error("Park pickup is not available for this store");
    if (sameState) throw new Error(`Park pickup is for orders outside ${settings.storeState}`);
    const label = `Park pickup in ${state}`;
    return free(label) || { fee: Math.max(0, Number(settings.parkPickupFee) || 0), label };
  }

  if (!settings.deliveryEnabled) throw new Error("Home delivery is not available for this store");

  let fee;
  let label;
  if (sameState) {
    if (zone === "same_city") {
      fee = settings.sameCityFee;
      label = `Home delivery within ${settings.storeCity || state}`;
    } else {
      fee = settings.sameStateFee;
      label = `Home delivery to another city in ${state}`;
    }
  } else {
    if (!settings.deliverOtherStates) {
      throw new Error(`This store only delivers within ${settings.storeState}`);
    }
    const custom = (settings.stateFees || []).find((s) => s.state === state);
    fee = custom ? custom.fee : settings.otherStatesFee;
    label = `Home delivery to ${state}`;
  }

  return free(label) || { fee: Math.max(0, Number(fee) || 0), label };
};

// A coupon stays valid until the END of its expiry day
export const couponExpired = (coupon) => {
  if (!coupon.expiresAt) return false;
  const end = new Date(coupon.expiresAt);
  end.setUTCHours(23, 59, 59, 999);
  return new Date() > end;
};

//  Coupon check (same rules as the storefront coupon box)
export const applyCoupon = async (userId, code, subtotal) => {
  if (!code?.trim()) return { discount: 0, couponCode: null };
  const coupon = await StoreCoupon.findOne({
    user: userId,
    code: code.toUpperCase().trim(),
    isActive: true,
  });
  if (!coupon) throw new Error("Invalid coupon code");
  if (couponExpired(coupon)) throw new Error("This coupon has expired");
  if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
    throw new Error("This coupon has reached its usage limit");
  }
  if (subtotal < coupon.minOrderAmount) {
    throw new Error(`Minimum order for this coupon is ${fmtN(coupon.minOrderAmount)}`);
  }
  const discount =
    coupon.discountType === "percent"
      ? Math.round((subtotal * coupon.discountValue) / 100)
      : Math.min(coupon.discountValue, subtotal);
  return { discount, couponCode: coupon.code };
};

//  Paystack API helpers
let bankCache = { at: 0, banks: [] };
export const listBanks = async () => {
  if (Date.now() - bankCache.at < 24 * 60 * 60 * 1000 && bankCache.banks.length) {
    return bankCache.banks;
  }
  const { data } = await paystack.get("/bank", { params: { country: "nigeria", perPage: 200 } });
  const seen = new Set();
  const banks = (data.data || [])
    .filter((b) => b.active !== false && !seen.has(b.code) && seen.add(b.code))
    .map((b) => ({ name: b.name, code: b.code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  bankCache = { at: Date.now(), banks };
  return banks;
};

export const resolveAccount = async (accountNumber, bankCode) => {
  const { data } = await paystack.get("/bank/resolve", {
    params: { account_number: accountNumber, bank_code: bankCode },
  });
  return data.data?.account_name;
};

export const upsertSubaccount = async ({ existingCode, businessName, bankCode, accountNumber }) => {
  const body = {
    business_name: businessName,
    settlement_bank: bankCode,
    account_number: accountNumber,
    // Required by Paystack; each checkout overrides it with transaction_charge
    percentage_charge: PLATFORM_FEE_RATE * 100,
  };
  if (existingCode) {
    const { data } = await paystack.put(`/subaccount/${existingCode}`, body);
    return data.data?.subaccount_code || existingCode;
  }
  const { data } = await paystack.post("/subaccount", body);
  return data.data.subaccount_code;
};

export const initializeTransaction = async (payload) => {
  const { data } = await paystack.post("/transaction/initialize", payload);
  return data.data; // { authorization_url, access_code, reference }
};

export const verifyTransaction = async (reference) => {
  const { data } = await paystack.get(`/transaction/verify/${encodeURIComponent(reference)}`);
  return data.data;
};

//  Customer + owner WhatsApp messages (best effort)
const sendWhatsApp = async (userId, phone, message) => {
  try {
    const { sendRawWhatsAppMessage } = await import("./whatsappService.js");
    await sendRawWhatsAppMessage(userId, phone, message);
  } catch (e) {
    console.log("Checkout WhatsApp message skipped:", e.message);
  }
};

const itemsText = (order, productBase = "") =>
  order.items
    .map((i) => {
      const opts = i.attributes && Object.keys(i.attributes).length
        ? ` (${Object.entries(i.attributes).map(([k, v]) => `${k}: ${v}`).join(", ")})`
        : "";
      const link = productBase && i.product ? `\n  🔗 ${productBase}/product/${i.product}` : "";
      return `• ${i.name}${opts} x${i.quantity} — ${fmtN(i.total)}${link}`;
    })
    .join("\n");

// Receipt with photos: one item = photo + receipt, several = receipt then photos
const sendReceipt = async (order, message, productBase, to = order.customerPhone) => {
  try {
    const { sendRawWhatsAppMessage, sendWhatsAppImage } = await import("./whatsappService.js");
    const withPhoto = order.items.filter((i) => i.image);

    if (order.items.length === 1 && withPhoto.length) {
      await sendWhatsAppImage(order.user, to, withPhoto[0].image, message);
      return;
    }

    await sendRawWhatsAppMessage(order.user, to, message);
    for (const item of withPhoto.slice(0, 4)) {
      const link = productBase && item.product ? `\n🔗 ${productBase}/product/${item.product}` : "";
      await sendWhatsAppImage(order.user, to, item.image, itemsText({ items: [item] }) + link);
      await new Promise((r) => setTimeout(r, 600));
    }
  } catch (e) {
    console.log("Checkout WhatsApp message skipped:", e.message);
  }
};

export const STATUS_MESSAGES = {
  processing: (o, biz) => `🔄 Your order *${o.orderNumber}* from ${biz} is being prepared.`,
  ready: (o, biz, addr) =>
    `✅ Your order *${o.orderNumber}* is ready for pickup!${addr ? `\n📍 ${addr}` : ""}\n\n_${biz}_`,
  shipped: (o, biz) =>
    o.deliveryMethod === "park"
      ? `🚌 Your order *${o.orderNumber}* from ${biz} has been sent to the park!\n\n` +
        `📍 *Collect at:* ${o.deliveryAddress}\n` +
        (o.courier ? `🚐 *Transport:* ${o.courier}\n` : "") +
        (o.waybillNumber ? `🧾 *Waybill no:* ${o.waybillNumber}\n` : "") +
        (o.driverPhone ? `📞 *Contact number:* ${o.driverPhone}\n` : "") +
        (o.waybillNumber
          ? `\nShow the waybill number at the park to collect your order.`
          : `\nCall the number above to collect your order when it gets to your city.`)
      : `🚚 Your order *${o.orderNumber}* from ${biz} is on the way!` +
        (o.riderFee ? `\n\n🛵 Please pay the *${fmtN(o.riderFee)}* delivery fee to the rider when it arrives.` : ""),
  delivered: (o, biz) => `📦 Your order *${o.orderNumber}* has been delivered. Thank you for shopping with ${biz}! 💜`,
  cancelled: (o, biz) =>
    `❌ Your order *${o.orderNumber}* from ${biz} was cancelled. Please contact us if you have any questions.`,
};

export const notifyCustomerStatus = async (order, status) => {
  const owner = await User.findById(order.user).select("businessName firstName lastName");
  const biz = owner?.businessName || `${owner?.firstName || ""} ${owner?.lastName || ""}`.trim() || "the store";
  const fn = STATUS_MESSAGES[status];
  if (!fn) return;
  let addr = "";
  if (status === "ready") {
    const CheckoutSettings = (await import("../models/CheckoutSettings.js")).default;
    const s = await CheckoutSettings.findOne({ user: order.user }).select("pickupAddress");
    addr = s?.pickupAddress || "";
  }
  const link = await orderTrackUrl(order);
  await sendWhatsApp(
    order.user,
    order.customerPhone,
    fn(
      { ...(order.toObject?.() ?? order), orderNumber: noLink(order.orderNumber) },
      biz,
      addr,
    ) + (link && status !== "cancelled" ? `\n\n📍 Track your order: ${link}` : ""),
  );
};

//  Mark a store order as paid (safe to call many times — runs once)
export const markOrderPaid = async (reference) => {
  const existing = await Order.findOne({ $or: [{ paystackRef: reference }, { paystackRefs: reference }] });
  if (!existing) return null;
  if (existing.paymentStatus === "paid") return existing;

  const tx = await verifyTransaction(reference);
  const expectedKobo = Math.round((existing.grandTotal || 0) * 100);
  if (tx.status !== "success" || Number(tx.amount) < expectedKobo) {
    return existing; // not paid (or wrong amount) — leave as pending
  }

  // Atomic: only the first caller flips it to paid
  const order = await Order.findOneAndUpdate(
    { _id: existing._id, paymentStatus: { $ne: "paid" } },
    {
      $set: {
        paymentStatus: "paid",
        amountPaid: existing.totalAmount,
        balance: 0,
        status: "confirmed",
        paymentDate: new Date(),
      },
      $push: { statusHistory: { status: "confirmed", at: new Date() } },
    },
    { new: true },
  );
  if (!order) return Order.findById(existing._id); // already processed elsewhere

  // Stock + order counts.
  // Stock is only taken if enough is left — two buyers can pay for the last one at the same time.
  const taken = [];
  const short = [];
  for (const item of order.items) {
    if (!item.product) continue;
    const qty = item.quantity;
    await Product.updateOne({ _id: item.product }, { $inc: { orderCount: qty } });

    const prod = await Product.findById(item.product).select("stockCount variants comboGroups comboStock name");
    if (!prod) continue;

    // Product total
    if (prod.stockCount !== null && prod.stockCount !== undefined) {
      const r = await Product.updateOne(
        { _id: item.product, stockCount: { $gte: qty } },
        { $inc: { stockCount: -qty } },
      );
      if (r.modifiedCount) {
        taken.push({ product: item.product, quantity: qty, option: null });
      } else {
        short.push(item.name);
        await Product.updateOne({ _id: item.product }, { $set: { stockCount: 0, inStock: false } });
      }
    }

    // Stock per option (e.g. Shoe Size 39)
    const os = optionStock(prod, item.attributes);
    if (os && os.idx !== -1) {
      const path = os.path;
      const r = await Product.updateOne(
        { _id: item.product, [path]: { $gte: qty } },
        { $inc: { [path]: -qty } },
      );
      if (r.modifiedCount) {
        taken.push({ product: item.product, quantity: qty, option: os.option });
      } else {
        short.push(`${item.name} (${os.group} ${os.option})`);
        await Product.updateOne({ _id: item.product }, { $set: { [path]: 0 } });
      }
    }
  }
  const shortList = [...new Set(short)];
  await Order.updateOne(
    { _id: order._id },
    { $set: { stockTaken: taken, stockShort: shortList } },
  );
  const shortNote = shortList.length
    ? `\n\n⚠️ *Not enough stock:* ${shortList.join(", ")}\nContact the customer to refund or offer a swap.`
    : "";
  await Product.updateMany(
    { _id: { $in: order.items.map((i) => i.product).filter(Boolean) }, stockCount: { $ne: null, $lte: 0 } },
    { $set: { stockCount: 0, inStock: false } },
  );

  checkLowStock(order.items.map((i) => i.product)).catch((e) => console.error("Low-stock check failed:", e.message));

  if (order.couponCode) {
    await StoreCoupon.updateOne({ user: order.user, code: order.couponCode }, { $inc: { usedCount: 1 } });
  }

  triggerWebhook({ userId: order.user, event: "order.paid", data: order });

  // Notify owner: dashboard + WhatsApp (to their own linked number)
  const owner = await User.findById(order.user).select("businessName firstName storeName");
  const biz = owner?.businessName || owner?.firstName || "your store";
  try {
    await createNotification({
      userId: order.user,
      type: "payment",
      title: "🛍️ New paid order",
      message:
        `${order.customerName} paid ${fmtN(order.grandTotal)} for order ${order.orderNumber}` +
        (shortList.length ? ` — ⚠️ not enough stock for: ${shortList.join(", ")}. Contact the customer.` : ""),
      link: "/dashboard/orders",
      meta: { orderId: order._id, reference },
    });
  } catch (e) {
    console.error("Order notification failed:", e.message);
  }

  const deliveryLine =
    order.deliveryMethod === "pickup"
      ? "📍 *Pickup*"
      : order.deliveryMethod === "park"
        ? `🚌 *Park pickup:* ${order.deliveryAddress}`
        : `🚚 *Home delivery:* ${order.deliveryAddress}${order.deliveryState ? `, ${order.deliveryState}` : ""}` +
          (order.riderFee ? `\n🛵 *Pay rider:* ${fmtN(order.riderFee)} delivery fee, paid to the rider directly` : "");

  const domain = await activeDomainFor(order.user);
  const site = (process.env.FRONTEND_URL || "https://gettrackeet.com").split(",")[0].trim().replace(/\/$/, "");
  const productBase = domain
    ? `https://${domain}`
    : owner?.storeName
      ? `${site}/store/${owner.storeName}`
      : "";
  const subtotal = order.items.reduce((s, i) => s + i.total, 0);
  const paidOn = new Date(order.paymentDate).toLocaleString("en-NG", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos",
  });

  const wa = await WhatsAppSettings.findOne({ user: order.user }).select("connected phoneNumber");
  if (wa?.connected && wa.phoneNumber) {
    sendReceipt(
      order,
      `🛍️ *New paid order — ${noLink(order.orderNumber)}*\n` +
        `Date: ${paidOn}\n\n` +
        `${itemsText(order, productBase)}\n\n` +
        `👤 ${order.customerName} (+${order.customerPhone})\n` +
        (order.customerEmail ? `✉️ ${order.customerEmail}\n` : "") +
        `${deliveryLine}\n` +
        (order.deliveryNote ? `📝 ${order.deliveryNote}\n` : "") +
        `\nSubtotal: ${fmtN(subtotal)}\n` +
        (order.discount ? `Discount: -${fmtN(order.discount)}\n` : "") +
        `Delivery: ${fmtN(order.deliveryFee)}\n` +
        `Customer paid: ${fmtN(order.grandTotal)}\n` +
        `Fees & commission: -${fmtN(order.grandTotal - order.vendorAmount)}\n` +
        `💰 You receive: *${fmtN(order.vendorAmount)}*${shortNote}\n\n` +
        `Manage it in your Trackeet dashboard → Orders.`,
      productBase,
      wa.phoneNumber,
    );
  }

  const trackLink = await orderTrackUrl(order);
  // Receipt to customer

    sendReceipt(
    order,
    `✅ *Payment received — thank you!*\n\n` +
      `Order: *${noLink(order.orderNumber)}*\n` +
      `Date: ${new Date(order.paymentDate).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })}\n\n` +
      `${itemsText(order, productBase)}\n\n` +
      `Subtotal: ${fmtN(subtotal)}\n` +
      (order.discount ? `Discount: -${fmtN(order.discount)}\n` : "") +
      `Delivery: ${fmtN(order.deliveryFee)}\n` +
      (order.processingFee ? `Fees: ${fmtN(order.processingFee)}\n` : "") +
      `*Total paid: ${fmtN(order.grandTotal)}*\n\n${deliveryLine}\n\n` +
      (trackLink ? `📍 Track your order: ${trackLink}\n\n` : "") +
      `We'll keep you updated here. _${biz}_`,
    productBase,
  );

  return order;
};


// Cancelled paid order → put back exactly what the payment took (runs once)
export const restoreOrderStock = async (orderId) => {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, paymentStatus: "paid", stockRestored: { $ne: true } },
    { $set: { stockRestored: true } },
    { new: true },
  );
  if (!order) return;

  for (const t of order.stockTaken || []) {
    if (!t.product || !t.quantity) continue;
    if (t.option === null || t.option === undefined) {
      await Product.updateOne(
        { _id: t.product, stockCount: { $ne: null } },
        { $inc: { stockCount: t.quantity }, $set: { inStock: true } },
      );
    } else {
           // Find the choice by name (its position may have changed since)
      const prod = await Product.findById(t.product).select("variants comboGroups comboStock");
      let path = null;
      const ci = (prod?.comboStock || []).findIndex((c) => `${c.a} / ${c.b}` === t.option);
      if (ci !== -1) {
        path = `comboStock.${ci}.qty`;
      } else {
        const vi = (prod?.variants || []).findIndex((v) => v.trackStock && v.options?.length);
        const idx = vi === -1 ? -1 : prod.variants[vi].options.indexOf(t.option);
        if (idx !== -1) path = `variants.${vi}.stock.${idx}`;
      }
      if (path) {
        await Product.updateOne({ _id: t.product }, { $inc: { [path]: t.quantity } });
      }
    }
  }

  if (order.couponCode) {
    await StoreCoupon.updateOne(
      { user: order.user, code: order.couponCode, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } },
    );
  }

  // Restocked above the alert level → products/sizes can alert again later
  checkLowStock((order.stockTaken || []).map((t) => t.product)).catch(() => {});
};