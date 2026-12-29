import WhatsAppSettings from "../models/WhatsAppSettings.js";
import WhatsAppLog from "../models/WhatsAppLog.js";
import Campaign from "../models/Campaign.js";
import Customer from "../models/Customer.js";
import Invoice from "../models/Invoice.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import {
  getWhatsAppStatus,
  getWhatsAppQR,
  disconnectWhatsApp,
  sendRawWhatsAppMessage,
} from "../services/whatsappService.js";
import User from "../models/User.js";
import { uploadImage } from "../config/cloudinary.js";
import { processCampaigns } from "../services/campaignService.js";

const PLAN_LIMITS = {
  free: { campaigns: 3 },
  starter: { campaigns: 15 },
  business: { campaigns: 50 },
  enterprise: { campaigns: Infinity },
};

export const getStatus = asyncHandler(async (req, res) => {
  const status = await getWhatsAppStatus(req.user._id.toString());
  res.json({ success: true, ...status });
});

export const uploadCampaignImage = asyncHandler(async (req, res) => {
  console.log("Upload request received:", req.file);
  if (!req.file) throw new AppError("No image uploaded", 400);
  try {
    const imageUrl = await uploadImage(req.file.path, "trackeet/campaigns");
    console.log("Uploaded to Cloudinary:", imageUrl);
    res.json({ success: true, imageUrl });
  } catch (err) {
    console.error("Cloudinary upload error:", err.message);
    throw new AppError("Failed to upload image", 500);
  }
});

export const getQR = asyncHandler(async (req, res) => {
  const qr = await getWhatsAppQR(req.user._id.toString());
  res.json({ success: true, qr });
});

export const disconnect = asyncHandler(async (req, res) => {
  await disconnectWhatsApp(req.user._id.toString());
  await WhatsAppSettings.findOneAndUpdate(
    { user: req.user._id },
    { connected: false },
  );
  res.json({ success: true, message: "Disconnected" });
});

export const getSettings = asyncHandler(async (req, res) => {
  let settings = await WhatsAppSettings.findOne({ user: req.user._id });
  if (!settings)
    settings = await WhatsAppSettings.create({ user: req.user._id });
  res.json({ success: true, settings });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const allowed = ["invoiceAuto", "paymentConfirm", "paymentReminder", "autoReply", "dailySummary"];
  const changes = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) changes[key] = !!req.body[key];
  }
  const settings = await WhatsAppSettings.findOneAndUpdate(
    { user: req.user._id },
    { $set: changes },
    { new: true, upsert: true },
  );
  res.json({ success: true, settings });
});

export const getCampaigns = asyncHandler(async (req, res) => {
  const campaigns = await Campaign.find({ user: req.user._id, deletedAt: null }).sort({
    createdAt: -1,
  });
  res.json({ success: true, campaigns });
});

export const deleteCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
  if (campaign) {
    campaign.deletedAt = new Date();
    campaign.queue = []; // stops any unsent messages
    campaign.total = campaign.sentCount + campaign.failedCount; // unsent ones free the daily cap
    await campaign.save();
  }
  res.json({ success: true, message: "Campaign deleted" });
});

export const createCampaign = asyncHandler(async (req, res) => {
  const { name, message, audience, campaignId, specificIds, imageUrl } =
    req.body;
  const uid = req.user._id;


  // Plan limit check
  const plan = req.user.plan || "free";
  const limit = PLAN_LIMITS[plan]?.campaigns ?? 3;
  if (limit !== Infinity) {
    // Count this month only (Nigeria time, UTC+1)
    const hour = 3600 * 1000;
    const local = new Date(Date.now() + hour);
    const monthStart = new Date(
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - hour,
    );
    const campaignCount = await Campaign.countDocuments({
      user: uid,
      createdAt: { $gte: monthStart },
    });
    if (campaignCount >= limit) {
      throw new AppError(
        `You've used all ${limit} campaigns for this month on the ${plan} plan. Upgrade for more, or wait until next month.`,
        403,
      );
    }
  }

  // Get customers based on audience
  let customers = [];
  if (audience === "all") {
    customers = await Customer.find({ user: uid });
  } else if (audience === "specific") {
    customers = await Customer.find({ user: uid, _id: { $in: specificIds } });
  } else if (audience === "recent") {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    customers = await Customer.find({
      user: uid,
      createdAt: { $gte: thirtyDaysAgo },
    });
  } else if (audience === "paid") {
    // Only customers who paid AFTER last paid campaign
    const lastPaidCampaign = await Campaign.findOne({
      user: uid,
      audience: "paid",
      status: { $ne: "Failed" },
    }).sort({ createdAt: -1 });

    const lastSentAt = lastPaidCampaign?.createdAt || new Date(0);

    const invoices = await Invoice.find({
      user: uid,
      status: "paid",
      paymentDate: { $gt: lastSentAt },
    }).populate("customer");

    customers = [
      ...new Map(
        invoices
          .filter((i) => i.customer)
          .map((i) => [i.customer._id.toString(), i.customer]),
      ).values(),
    ];

    if (customers.length === 0) {
      return res.json({
        success: false,
        message: "No new paid customers since your last campaign",
      });
    }
  } else {
    // pending, overdue — always send to ALL matching every time
    const invoices = await Invoice.find({
      user: uid,
      status: audience,
    }).populate("customer");
    customers = [
      ...new Map(
        invoices
          .filter((i) => i.customer)
          .map((i) => [i.customer._id.toString(), i.customer]),
      ).values(),
    ];
  }

  console.log(`Found ${customers.length} customers for audience: ${audience}`);

  // Resend — only new customers
  if (campaignId) {
    const existing = await Campaign.findOne({ _id: campaignId, user: uid });
    const alreadySentIds = (existing?.recipients || []).map((id) =>
      id.toString(),
    );
    customers = customers.filter(
      (c) => !alreadySentIds.includes(c._id.toString()),
    );
    if (customers.length === 0) {
      return res.json({
        success: false,
        message: "No new customers to send to",
      });
    }
  }

  const { scheduledAt } = req.body;
  const startAt = scheduledAt ? new Date(scheduledAt) : new Date();
  if (Number.isNaN(startAt.getTime()))
    throw new AppError("Invalid schedule date", 400);

  customers = customers.filter((c) => !c.marketingOptOut);

  if (!customers.length)
    return res.json({ success: false, message: "No customers to send to" });

  // Daily cap to protect the seller's WhatsApp number
  const day = 24 * 3600 * 1000;
  const nearby = await Campaign.find({
    user: uid,
    startAt: { $gt: new Date(startAt - day), $lt: new Date(+startAt + day) },
  }).select("total");
  const used = nearby.reduce((sum, c) => sum + c.total, 0);
  if (used + customers.length > 100)
    throw new AppError(
      `To protect your number, campaigns are limited to 100 messages a day. You can add ${Math.max(0, 100 - used)} more.`,
      400,
    );

  const campaign = await Campaign.create({
    user: uid,
    name,
    message,
    imageUrl,
    audience,
    status: scheduledAt ? "Scheduled" : "In Progress",
    scheduledAt: scheduledAt ? startAt : undefined,
    startAt,
    queue: customers.map((c) => c._id),
    total: customers.length,
  });

  processCampaigns().catch((err) => console.error("Campaign error:", err.message));
  res.status(201).json({ success: true, campaign });
});

export const getLogs = asyncHandler(async (req, res) => {
  const logs = await WhatsAppLog.find({ user: req.user._id })
    .populate("customer", "name")
    .sort({ sentAt: -1 })
    .limit(50);
  res.json({ success: true, logs });
});

export const takeOver = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  if (!phone) throw new AppError("Phone required", 400);
  const { takeOverConversation } =
    await import("../services/whatsappService.js");
  takeOverConversation(req.user._id.toString(), phone);
  res.json({ success: true, message: `Took over conversation with ${phone}` });
});

export const releaseChat = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  if (!phone) throw new AppError("Phone required", 400);
  const { releaseConversation } =
    await import("../services/whatsappService.js");
  releaseConversation(req.user._id.toString(), phone);
  res.json({ success: true, message: `Bot restored for ${phone}` });
});
