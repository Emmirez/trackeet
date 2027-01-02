import crypto from "crypto";
import Webhook from "../models/Webhook.js";
import { assertSafeUrl } from "../utils/safeUrl.js";
import User from "../models/User.js";

export const deliverWebhook = async (webhook, event, data) => {
  let ok = false;
  let error = "";
  try {
    await assertSafeUrl(webhook.url);
    const timestamp = new Date().toISOString();
    const body = JSON.stringify({ event, data, timestamp });
    const headers = {
      "Content-Type": "application/json",
      "X-Trackeet-Event": event,
      "X-Trackeet-Time": timestamp,
    };
    if (webhook.secret) {
      const signature = crypto.createHmac("sha256", webhook.secret).update(body).digest("hex");
      headers["X-Trackeet-Signature"] = `sha256=${signature}`;
    }

    const response = await fetch(webhook.url, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    ok = response.ok;
    if (!ok) error = `Your URL replied with status ${response.status}`;
  } catch (err) {
    error = err.message;
  }

  if (ok) {
    webhook.successCount = (webhook.successCount || 0) + 1;
    webhook.lastTriggered = new Date();
    webhook.failCount = 0;
  } else {
    webhook.failCount = (webhook.failCount || 0) + 1;
    if (webhook.failCount >= 10) webhook.status = "disabled";
  }
  await webhook.save();
  console.log(`${ok ? "✅" : "❌"} Webhook ${event} → ${webhook.url} ${error}`);
  return { ok, error };
};

export const triggerWebhook = async ({ userId, event, data }) => {
  try {
    const owner = await User.findById(userId).select("plan status");
    if (!owner || owner.status === "suspended" || (owner.plan || "free") === "free") return;
    const webhooks = await Webhook.find({ user: userId, status: "active", events: event });
    for (const webhook of webhooks) await deliverWebhook(webhook, event, data);
  } catch (err) {
    console.error("Webhook trigger error:", err.message);
  }
};