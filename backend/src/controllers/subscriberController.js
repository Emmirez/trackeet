import Subscriber from "../models/Subscriber.js";
import User from "../models/User.js";
import crypto from "crypto";
import { asyncHandler, AppError } from "../utils/appError.js";
import { activeDomainFor } from "./domainController.js";

const escapeHtml = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const siteUrl = () =>
  (process.env.FRONTEND_URL || "https://gettrackeet.com")
    .split(",")[0]
    .trim()
    .replace(/\/$/, "");

// Public — customer subscribes from storefront
export const subscribe = asyncHandler(async (req, res) => {
  const { storeName } = req.params;
  const { name } = req.body;
  const email = String(req.body.email || "").trim().toLowerCase();

  if (!/^\S+@\S+\.\S+$/.test(email))
    throw new AppError("Enter a valid email address", 400);

  const store = await User.findOne({ storeName });
  if (!store) throw new AppError("Store not found", 404);

  const existing = await Subscriber.findOne({ store: store._id, email });
  if (existing) {
    if (!existing.isActive) {
      existing.isActive = true;
      await existing.save();
      return res.json({
        success: true,
        message: "You're back! Subscribed successfully.",
      });
    }
    return res.json({ success: true, message: "You're already subscribed!" });
  }

  const unsubscribeToken = crypto.randomBytes(32).toString("hex");

  await Subscriber.create({
    store: store._id,
    storeName,
    email,
    name: name?.trim() || null,
    unsubscribeToken,
  });

  res
    .status(201)
    .json({ success: true, message: "Subscribed successfully! 🎉" });
});

// Public — unsubscribe via token in email
export const unsubscribe = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const subscriber = await Subscriber.findOne({ unsubscribeToken: token });
  if (!subscriber) throw new AppError("Invalid unsubscribe link", 404);

  subscriber.isActive = false;
  await subscriber.save();

  res.json({ success: true, message: "Unsubscribed successfully." });
});

// Owner — get all subscribers
export const getSubscribers = asyncHandler(async (req, res) => {
  const subscribers = await Subscriber.find({
    store: req.user._id,
    isActive: true,
  }).sort({ createdAt: -1 });

  res.json({ success: true, subscribers, total: subscribers.length });
});

// Owner — send newsletter (replies straight away, emails go out in the background)
export const sendNewsletter = asyncHandler(async (req, res) => {
  // Newsletters are a Business / Enterprise feature
  if (!["business", "enterprise"].includes(req.user.plan)) {
    throw new AppError(
      "Sending newsletters is available on the Business and Enterprise plans. Upgrade to email your subscribers.",
      403,
    );
  }

  const { subject, message } = req.body;
  if (!subject?.trim()) throw new AppError("Subject is required", 400);
  if (!message?.trim()) throw new AppError("Message is required", 400);

  const subscribers = await Subscriber.find({
    store: req.user._id,
    isActive: true,
  }).select("email unsubscribeToken");

  if (subscribers.length === 0)
    throw new AppError("No active subscribers", 400);

  const { sendEmail } = await import("../services/emailService.js");
  const bizName = escapeHtml(req.user.businessName || "Our Store");
  const safeSubject = escapeHtml(subject.trim());
  const safeMessage = escapeHtml(message.trim());

  // Store link: custom domain if active, otherwise the Trackeet store page
  const domain = await activeDomainFor(req.user._id).catch(() => null);
  const storeUrl = domain
    ? `https://${domain}`
    : `${siteUrl()}/store/${req.user.storeName}`;

  res.json({
    success: true,
    message: `Sending your newsletter to ${subscribers.length} subscriber${subscribers.length === 1 ? "" : "s"}…`,
    total: subscribers.length,
  });

  // Background send — a short pause between emails keeps the email provider happy
  (async () => {
    let sent = 0;
    let failed = 0;
    for (const sub of subscribers) {
      try {
        const unsubscribeUrl = `${siteUrl()}/unsubscribe/${sub.unsubscribeToken}`;
        await sendEmail({
          to: sub.email,
          subject: subject.trim(),
          html: `
            <div style="font-family:sans-serif;max-width:560px;margin:0 auto;">
              <div style="background:#7C3AED;padding:24px;border-radius:16px 16px 0 0;text-align:center;">
                <h1 style="color:#fff;margin:0;font-size:20px;">${bizName}</h1>
              </div>
              <div style="background:#fff;padding:32px;border-radius:0 0 16px 16px;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                <h2 style="color:#0f172a;margin:0 0 16px;">${safeSubject}</h2>
                <p style="color:#64748b;line-height:1.7;white-space:pre-wrap;">${safeMessage}</p>
                <div style="text-align:center;margin:28px 0;">
                  <a href="${storeUrl}" style="background:#7C3AED;color:#fff;text-decoration:none;padding:12px 28px;border-radius:12px;font-size:14px;font-weight:700;display:inline-block;">
                    Visit Our Store →
                  </a>
                </div>
              </div>
              <p style="text-align:center;color:#94a3b8;font-size:11px;margin-top:16px;">
                You received this because you subscribed to ${bizName}.
                <a href="${unsubscribeUrl}" style="color:#94a3b8;">Unsubscribe</a>
              </p>
            </div>
          `,
        });
        sent++;
      } catch {
        failed++;
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    console.log(`Newsletter for ${req.user.storeName}: ${sent} sent, ${failed} failed`);
  })();
});

// Owner — delete subscriber
export const deleteSubscriber = asyncHandler(async (req, res) => {
  await Subscriber.findOneAndDelete({
    _id: req.params.id,
    store: req.user._id,
  });
  res.json({ success: true, message: "Subscriber removed" });
});
