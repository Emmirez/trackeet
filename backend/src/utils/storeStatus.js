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

  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hasTimes = (h) => !!(h?.open && h?.close && !h.closed);
const toMinutes = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const time12 = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

// Outside opening hours? Returns null when open
export const hoursClosedInfo = (owner) => {
  const hours = owner?.businessHours;
  if (owner?.alwaysOpen || !hours || !DAYS.some((d) => hasTimes(hours[d]))) return null;

  const now = new Date(Date.now() + 60 * 60 * 1000); // Nigeria is UTC+1
  const day = now.getUTCDay();
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const today = hours[DAYS[day]];

  if (hasTimes(today)) {
    if (minutes >= toMinutes(today.open) && minutes < toMinutes(today.close)) return null;
    if (minutes < toMinutes(today.open)) return { opens: `today at ${time12(today.open)}` };
  }

  for (let i = 1; i <= 7; i++) {
    const name = DAYS[(day + i) % 7];
    if (hasTimes(hours[name])) {
      return { opens: `${i === 1 ? "tomorrow" : `on ${cap(name)}`} at ${time12(hours[name].open)}` };
    }
  }
  return null;
};

// The saved hours, for the "what are your hours?" reply
export const hoursText = (owner) => {
  if (owner?.alwaysOpen) return "We're open 24/7.";
  const hours = owner?.businessHours;
  if (!DAYS.some((d) => hasTimes(hours?.[d]))) return "Send us a message and we'll confirm our hours.";
  return [...DAYS.slice(1), DAYS[0]]
    .map((d) =>
      hasTimes(hours[d])
        ? `🕗 *${cap(d)}:* ${time12(hours[d].open)} — ${time12(hours[d].close)}`
        : `❌ *${cap(d)}:* Closed`,
    )
    .join("\n");
};