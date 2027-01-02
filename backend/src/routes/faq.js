import express from "express";
import StoreFaq from "../models/StoreFaq.js";
import User from "../models/User.js";
import CheckoutSettings from "../models/CheckoutSettings.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler, AppError } from "../utils/appError.js";

const SERVICES = ["beauty", "home_services", "printing", "freelance", "pos"];

const FIRST = {
  fashion: [
    ["Can I exchange if it doesn't fit?", "If your item doesn't fit, message us as soon as you receive it. Keep it unworn with its tags while we confirm your exchange options."],
  ],
  food: [
    ["How long will my order take?", "It depends on the meal and your location. We'll confirm the time when you order."],
    ["Can I make special requests?", "Yes, tell us in your message, e.g. less pepper."],
  ],
  beauty: [
    ["How do I book?", "Open a service, pick your date and time, then send your booking on WhatsApp."],
    ["Can I reschedule?", "Please message us as early as you can and we'll find another time."],
  ],
  pharmacy: [
    ["Do I need a prescription?", "Some medicines need one. Please send it to us on WhatsApp before ordering."],
  ],
  electronics: [
    ["Is there a warranty?", "Check the product details, or chat with us to confirm before you buy."],
  ],
  furniture: [
    ["Can I get a different size or finish?", "Chat with us about what you need and we'll confirm if it's possible."],
  ],
  home_services: [["How do I book a visit?", "Open a service, pick a date and time, and send it on WhatsApp."]],
  printing: [["How do I send my design?", "Order on WhatsApp, then attach your file in the chat."]],
  freelance: [["How do we start?", "Choose a package, message us on WhatsApp and tell us about your project."]],
  pos: [["What are your charges?", "Each service shows its charge. Chat with us for larger amounts."]],
};

const defaultFaqs = (category, s,hasPolicy) => {
  const service = SERVICES.includes(category);
  const options = [];
  if (s?.deliveryEnabled) options.push("home delivery");
  if (s?.pickupEnabled) options.push("pickup");
  if (s?.parkPickupEnabled) options.push("park pickup (waybill)");
  const online = !service && !!s?.payout?.subaccountCode && options.length > 0;

  const list = [...(FIRST[category] || [])];
  list.push([
    "How do I order?",
    "Open what you want and tap Order via WhatsApp" + (online ? ", or pay online." : "."),
  ]);
    if (category === "fashion") {
    list[0] = [
      "Can I exchange if it doesn't fit?",
      hasPolicy
        ? "Please read our Refund Policy at the bottom of this page for exchange terms. If your item doesn't fit, message us as soon as you receive it."
        : "If your item doesn't fit, message us as soon as you receive it. Keep it unworn with its tags while we confirm your exchange options.",
    ];
  }
    if (online && !["food", "pharmacy"].includes(category)) {
    list.push([
      "How do I buy the same product in different colors, sizes or materials?",
      "Choose your color, size or material and add the product to your cart. Then go back to the same product, pick another color, size or material, and add it to your cart again. Repeat for as many options as you want.",
    ]);
  }
  list.push([
    "How can I pay?",
    online
      ? "Pay online with Paystack at checkout, or order on WhatsApp and we'll share payment details."
      : "We'll share payment details with you on WhatsApp.",
  ]);
  if (!service) {
    list.push([
      "Do you deliver?",
      online
        ? `We offer ${options.join(", ")}. Any fee is shown at checkout.`
        : "Chat with us to confirm delivery to your area and the fee.",
    ]);
  }
  return list.slice(0, 5).map(([q, a]) => ({ q, a }));
};

const build = async (owner) => {
  const [faq, settings] = await Promise.all([
    StoreFaq.findOne({ user: owner._id }),
    CheckoutSettings.findOne({ user: owner._id }),
  ]);
  return {
    enabled: faq?.enabled ?? true,
    custom: !!faq?.custom,
    items: faq?.custom ? faq.items : defaultFaqs(owner.businessCategory || "general", settings, !!owner.refundPolicy),
  };
};

const r = express.Router();

r.get("/store/:storeName", asyncHandler(async (req, res) => {
  const owner = await User.findOne({ storeName: req.params.storeName, storeActive: true })
    .select("businessCategory refundPolicy");
  if (!owner) throw new AppError("Store not found", 404);
  const data = await build(owner);
  res.json({ success: true, items: data.enabled ? data.items : [] });
}));

r.use(protect);

r.get("/", asyncHandler(async (req, res) => {
  res.json({ success: true, ...(await build(req.user)) });
}));

r.put("/", asyncHandler(async (req, res) => {
  const changes = {};
  if (req.body.enabled !== undefined) changes.enabled = !!req.body.enabled;
  if (Array.isArray(req.body.items)) {
    changes.custom = true;
    changes.items = req.body.items
      .map((i) => ({
        q: String(i?.q || "").trim().slice(0, 150),
        a: String(i?.a || "").trim().slice(0, 600),
      }))
      .filter((i) => i.q && i.a)
      .slice(0, 8);
  }
  await StoreFaq.updateOne({ user: req.user._id }, { $set: changes }, { upsert: true });
  res.json({ success: true, ...(await build(req.user)) });
}));

// Back to the ready-made questions
r.delete("/", asyncHandler(async (req, res) => {
  await StoreFaq.updateOne({ user: req.user._id }, { $set: { custom: false, items: [] } });
  res.json({ success: true, ...(await build(req.user)) });
}));

export default r;