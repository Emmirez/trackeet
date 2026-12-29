// Owner can close the store for a while (maintenance, restocking, holiday...)

export const CLOSED_REASONS = {
  maintenance: { emoji: "🔧", title: "We're doing some maintenance" },
  restocking: { emoji: "📦", title: "We're restocking" },
  holiday: { emoji: "🏖️", title: "We're on a short break" },
  unavailable: { emoji: "⏸️", title: "We're temporarily unavailable" },
};

// Closed right now? (opens again by itself once the reopen date arrives)
export const storeClosedInfo = (owner) => {
  if (!owner?.storeClosed) return null;
  if (owner.storeReopenAt && new Date() >= new Date(owner.storeReopenAt)) return null;
  const r = CLOSED_REASONS[owner.storeClosedReason] || { emoji: "🏪", title: "We're closed for now" };
  return {
    emoji: r.emoji,
    title: r.title,
    message: owner.storeClosedMessage || "",
    reopenAt: owner.storeReopenAt || null,
  };
};

// "Tue 5 Jan"
export const reopenText = (d) =>
  new Date(d).toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Lagos",
  });