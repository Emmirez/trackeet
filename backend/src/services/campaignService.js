import cron from "node-cron";
import Campaign from "../models/Campaign.js";
import Customer from "../models/Customer.js";
import User from "../models/User.js";
import WhatsAppSettings from "../models/WhatsAppSettings.js";
import { sendRawWhatsAppMessage, sendWhatsAppImage } from "./whatsappService.js";

const busyUsers = new Set(); // one campaign at a time per business
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const run = async (campaign) => {
  const userId = campaign.user.toString();
  if (busyUsers.has(userId)) return;
  busyUsers.add(userId);

  try {
    await Campaign.updateOne({ _id: campaign._id }, { status: "In Progress" });
    const owner = await User.findById(userId).select("businessName");
    const bizName = owner?.businessName || "Trackeet";

    for (const customerId of campaign.queue) {
      const settings = await WhatsAppSettings.findOne({ user: userId });
      if (!settings?.connected) return; // try again later

      // Take the customer off the queue first, so a restart never sends twice.
      // Nothing returned means the campaign was deleted.
      const claimed = await Campaign.findOneAndUpdate(
        { _id: campaign._id, queue: customerId },
        { $pull: { queue: customerId } },
      );
      if (!claimed) return;

      const customer = await Customer.findOne({ _id: customerId, user: userId });
      if (!customer || customer.marketingOptOut) continue;

      const text = campaign.message
        .replace(/{name}/g, customer.name)
        .replace(/{business}/g, bizName)
        .replace(/{phone}/g, customer.phone || "") + "\n\nReply STOP to opt out.";

      try {
        if (campaign.imageUrl) {
          await sendWhatsAppImage(userId, customer.phone, campaign.imageUrl, text);
        } else {
          await sendRawWhatsAppMessage(userId, customer.phone, text);
        }
        await Campaign.updateOne(
          { _id: campaign._id },
          { $inc: { sentCount: 1 }, $push: { recipients: customerId } },
        );
      } catch (err) {
        console.error(`Campaign send failed for ${customer.name}:`, err.message);
        await Campaign.updateOne({ _id: campaign._id }, { $inc: { failedCount: 1 } });
      }

      await sleep(8000 + Math.random() * 12000);
    }

    const done = await Campaign.findById(campaign._id);
    if (!done) return;
    done.status = done.sentCount === 0 && done.failedCount > 0 ? "Failed" : "Completed";
    done.sentAt = new Date();
    await done.save();
  } finally {
    busyUsers.delete(userId);
  }
};

export const processCampaigns = async () => {
  const due = await Campaign.find({
    status: { $in: ["Scheduled", "In Progress"] },
    deletedAt: null,
    startAt: { $lte: new Date() },
  }).sort({ startAt: 1 });

  for (const c of due) {
    run(c).catch((err) => console.error("Campaign error:", err.message));
  }
};

export const startCampaignWorker = () => {
  cron.schedule("* * * * *", () =>
    processCampaigns().catch((err) => console.error("Campaign check failed:", err.message)),
  );
};