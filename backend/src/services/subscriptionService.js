import Subscription from "../models/Subscription.js";
import User from "../models/User.js";
import Referral from "../models/Referral.js";

// Plan changes: upgrades start now with credit for unused days,
// downgrades and renewals start when the current plan ends.

export const PLAN_RANK = { free: 0, starter: 1, business: 2, enterprise: 3 };
const DAY = 24 * 60 * 60 * 1000;
const periodMs = (annual) => (annual ? 12 : 1) * 30 * DAY;

const idOf = (u) => u?._id || u;

// The plan the user is on right now (paid and not yet ended)
export const getCurrentSub = (userId) =>
  Subscription.findOne({
    user: idOf(userId),
    status: "active",
    endDate: { $gt: new Date() },
  }).sort({ endDate: -1 });

export const getScheduledSubs = (userId) =>
  Subscription.find({ user: idOf(userId), status: "scheduled" }).sort({ startDate: 1 });

// What switching to `planId` would cost and when it would start.
// price = full price of the new plan for the chosen period.
export const quoteChange = async (userId, planId, annual, price) => {
  const now = Date.now();
  const current = await getCurrentSub(userId);
  const scheduled = await getScheduledSubs(userId);

  if (scheduled.length) {
    const next = scheduled[scheduled.length - 1];
    return {
      type: "blocked",
      blocked: `You already have a ${next.plan} plan starting on ${next.startDate.toDateString()}. Contact support to change it.`,
      price,
      credit: 0,
      amount: price,
    };
  }

  if (!current) {
    return { type: "new", price, credit: 0, amount: price, startsAt: new Date(now) };
  }

  const currentRank = PLAN_RANK[current.plan] || 0;
  const newRank = PLAN_RANK[planId] || 0;

  if (planId === current.plan) {
    return { type: "renew", price, credit: 0, amount: price, startsAt: current.endDate, currentEnds: current.endDate };
  }

  if (newRank > currentRank) {
    // Credit = value of the unused part of what they paid for the current plan
    const total = Math.max(1, current.endDate - current.startDate);
    const left = Math.max(0, current.endDate - now);
    const credit = Math.min(price, Math.floor(((current.amount || 0) * left) / total));
    return {
      type: "upgrade",
      price,
      credit,
      amount: Math.max(0, price - credit),
      startsAt: new Date(now),
      currentEnds: current.endDate,
    };
  }

  return { type: "downgrade", price, credit: 0, amount: price, startsAt: current.endDate, currentEnds: current.endDate };
};

// Turn a paid subscription on. Safe to call more than once: returns true only the first time.
//  - upgrade / new: starts now; the old plan is closed ("replaced")
//  - renew / downgrade: starts when the current plan ends ("scheduled")
export const activateSubscription = async (sub) => {
  // Claim it so two callers (verify + webhook) can't both activate it
  const claimed = await Subscription.findOneAndUpdate(
    { _id: sub._id, status: "pending" },
    { $set: { status: "activating", paymentVerified: true } },
    { new: true },
  );
  if (!claimed) return false;

  try {
    await startClaimed(claimed);
  } catch (e) {
    await Subscription.updateOne({ _id: claimed._id, status: "activating" }, { $set: { status: "pending" } });
    throw e;
  }

  // Runs once per paid subscription: use up free months, reward the referral
  try {
    await afterActivation(claimed);
  } catch (e) {
    console.error("Free months / referral reward failed:", e.message);
  }
  return true;
};

const afterActivation = async (sub) => {
  const userId = idOf(sub.user);

  // 1. Take off the free month that was discounted on this payment
  if (sub.freeMonthsUsed > 0) {
    await User.updateOne(
      { _id: userId, freeMonthsBalance: { $gte: sub.freeMonthsUsed } },
      { $inc: { freeMonthsBalance: -sub.freeMonthsUsed } },
    );
  }

  // 2. Referral reward — only for a real payment (not free / fully covered)
  if (!(sub.amount > 0)) return;
  const user = await User.findById(userId).select("referredBy");
  if (!user?.referredBy) return;

  // Claim the referral in one step so it can never be rewarded twice
  const referral = await Referral.findOneAndUpdate(
    { referrer: user.referredBy, referred: userId, status: "pending" },
    { $set: { status: "converted", convertedAt: new Date(), referredPlan: sub.plan } },
    { new: true },
  );
  if (!referral) return;

  // Referrer can earn at most 20 free months per calendar month
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  const earlierThisMonth = await Referral.countDocuments({
    referrer: user.referredBy,
    status: "converted",
    convertedAt: { $gte: startOfMonth },
    _id: { $ne: referral._id },
  });
  const referrerBonus = earlierThisMonth < 20 ? 1 : 0;

  if (referrerBonus) {
    await User.updateOne({ _id: user.referredBy }, { $inc: { freeMonthsBalance: 1 } });
  }
  await User.updateOne({ _id: userId }, { $inc: { freeMonthsBalance: 1 } });

  referral.freeMonthsAwarded = 1 + referrerBonus;
  await referral.save();
};

const startClaimed = async (claimed) => {
  const userId = idOf(claimed.user);
  const now = new Date();
  const current = await getCurrentSub(userId);
  const currentRank = current ? PLAN_RANK[current.plan] || 0 : -1;
  const newRank = PLAN_RANK[claimed.plan] || 0;
  const startsLater = current && (current.plan === claimed.plan || newRank < currentRank);

  if (startsLater) {
    claimed.startDate = current.endDate;
    claimed.endDate = new Date(current.endDate.getTime() + periodMs(claimed.annual));
    claimed.status = "scheduled";
    claimed.changeType = current.plan === claimed.plan ? "renew" : "downgrade";
    await claimed.save();
    return true;
  }

  // Starts now: close whatever plan they were on
  await Subscription.updateMany(
    { user: userId, status: "active", _id: { $ne: claimed._id } },
    { $set: { status: "replaced", replacedAt: now } },
  );
  claimed.startDate = now;
  claimed.endDate = new Date(now.getTime() + periodMs(claimed.annual));
  claimed.status = "active";
  if (!claimed.changeType) claimed.changeType = current ? "upgrade" : "new";
  await claimed.save();
  await User.findByIdAndUpdate(userId, { plan: claimed.plan });
  return true;
};

// Daily: start scheduled plans whose time has come, then end expired ones.
// Returns { started: [sub], downgraded: [sub] } so the caller can notify users.
export const processSubscriptionRollover = async () => {
  const now = new Date();
  const started = [];
  const downgraded = [];

  const due = await Subscription.find({ status: "scheduled", startDate: { $lte: now } }).sort({ startDate: 1 });
  for (const sub of due) {
    await Subscription.updateMany(
      { user: sub.user, status: "active", _id: { $ne: sub._id } },
      { $set: { status: "replaced", replacedAt: now } },
    );
    sub.status = "active";
    await sub.save();
    await User.findByIdAndUpdate(sub.user, { plan: sub.plan });
    started.push(sub);
  }

  const expired = await Subscription.find({ status: "active", endDate: { $lt: now } });
  for (const sub of expired) {
    sub.status = "expired";
    await sub.save();
    const stillActive = await getCurrentSub(sub.user);
    if (stillActive) {
      await User.findByIdAndUpdate(sub.user, { plan: stillActive.plan });
    } else {
      await User.findByIdAndUpdate(sub.user, { plan: "free" });
      downgraded.push(sub);
    }
  }

  return { started, downgraded };
};