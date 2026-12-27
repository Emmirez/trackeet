import cron from "node-cron";
import Order from "../models/Order.js";
import User from "../models/User.js";
import CheckoutSettings from "../models/CheckoutSettings.js";
import WhatsAppSettings from "../models/WhatsAppSettings.js";
import { markOrderPaid, orderTrackUrl, fmtN } from "./checkoutService.js";

const HOUR = 60 * 60 * 1000;
const REMIND_AFTER = 1 * HOUR; // nudge 1 hour after checkout started
const EXPIRE_AFTER = 48 * HOUR; // unpaid checkouts expire after 48 hours

const unpaidCheckout = {
  paymentMethod: "paystack",
  source: "storefront",
  paymentStatus: { $ne: "paid" },
  status: "pending",
};

// 1) One WhatsApp reminder for checkouts started over an hour ago and still unpaid
export const sendUnpaidReminders = async () => {
  const now = Date.now();
  const orders = await Order.find({
    ...unpaidCheckout,
    reminderSentAt: null,
    createdAt: { $lte: new Date(now - REMIND_AFTER), $gte: new Date(now - EXPIRE_AFTER) },
  })
    .sort({ createdAt: 1 })
    .limit(50);

  for (const order of orders) {
    try {
      // Claim it first so a reminder is never sent twice
      const claimed = await Order.updateOne(
        { _id: order._id, reminderSentAt: null },
        { $set: { reminderSentAt: new Date() } },
      );
      if (!claimed.modifiedCount) continue;

      // Maybe they paid and the webhook was missed — check with Paystack first
      const fresh = await markOrderPaid(order.paystackRef).catch(() => null);
      if (fresh?.paymentStatus === "paid") continue;

      const settings = await CheckoutSettings.findOne({ user: order.user }).select("remindUnpaid");
      if (settings?.remindUnpaid === false) continue;

      const wa = await WhatsAppSettings.findOne({ user: order.user }).select("connected");
      if (!wa?.connected) continue; // reminders go out from the store's own WhatsApp

      const owner = await User.findById(order.user).select("businessName firstName");
      const biz = owner?.businessName || owner?.firstName || "the store";
      const link = await orderTrackUrl(order);
      if (!link) continue;

      const firstName = (order.customerName || "").split(" ")[0] || "there";
      const items = order.items
        .slice(0, 3)
        .map((i) => `• ${i.name} x${i.quantity}`)
        .join("\n");
      const more = order.items.length > 3 ? `\n• +${order.items.length - 3} more` : "";

      const { sendRawWhatsAppMessage } = await import("./whatsappService.js");
      await sendRawWhatsAppMessage(
        order.user,
        order.customerPhone,
        `Hi ${firstName} 👋\n\nYour order from *${biz}* is still waiting for payment:\n\n${items}${more}\n\n` +
          `*Total: ${fmtN(order.grandTotal)}*\n\n` +
          `Complete your payment here:\n${link}\n\n` +
          `_This link expires in 48 hours. Ignore this message if you've changed your mind._`,
      );
    } catch (e) {
      console.error(`Unpaid reminder failed for ${order.orderNumber}:`, e.message);
    }
  }
};

// 2) Expire checkouts that were never paid within 48 hours
export const expireAbandonedCheckouts = async () => {
  const cutoff = new Date(Date.now() - EXPIRE_AFTER);
  const stale = await Order.find({ ...unpaidCheckout, createdAt: { $lt: cutoff } })
    .select("paystackRef")
    .limit(100);

  let expired = 0;
  for (const order of stale) {
    // Last check with Paystack, in case it was paid
    const fresh = await markOrderPaid(order.paystackRef).catch(() => null);
    if (fresh?.paymentStatus === "paid") continue;
    const r = await Order.updateOne(
      { _id: order._id, paymentStatus: { $ne: "paid" }, status: "pending" },
      { $set: { status: "cancelled", cancelReason: "Abandoned checkout (not paid in 48 hours)", abandonedAt: new Date() } },
    );
    expired += r.modifiedCount;
  }
  if (expired) console.log(`🧹 Expired ${expired} abandoned checkout(s)`);
};

export const startCheckoutReminders = () => {
  // Every 10 minutes
  cron.schedule("*/10 * * * *", async () => {
    try {
      await sendUnpaidReminders();
      await expireAbandonedCheckouts();
    } catch (e) {
      console.error("Checkout reminder job failed:", e.message);
    }
  });
};