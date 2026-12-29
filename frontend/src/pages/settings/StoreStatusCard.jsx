import { useState } from "react";
import toast from "react-hot-toast";
import { profileAPI } from "../../services/api.js";
import useAuthStore from "../../store/authStore.js";
import StoreClosedBanner from "../store/components/StoreClosedBanner.jsx";

const REASONS = [
  {
    value: "maintenance",
    emoji: "🔧",
    label: "Maintenance",
    title: "We're doing some maintenance",
    sample: "We're making some improvements to serve you better.",
  },
  {
    value: "restocking",
    emoji: "📦",
    label: "Restocking",
    title: "We're restocking",
    sample: "New stock is on the way — fresh items coming soon!",
  },
  {
    value: "holiday",
    emoji: "🏖️",
    label: "On a break",
    title: "We're on a short break",
    sample: "We're taking a short break and will be back soon.",
  },
  {
    value: "unavailable",
    emoji: "⏸️",
    label: "Unavailable",
    title: "We're temporarily unavailable",
    sample: "We're not taking orders right now.",
  },
];

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

export default function StoreStatusCard() {
  const { user, updateUser } = useAuthStore();
  const reopenPassed = user?.storeReopenAt && new Date(user.storeReopenAt) <= new Date();
  const savedClosed = !!user?.storeClosed && !reopenPassed;

  const [closed, setClosed] = useState(savedClosed);
  const [reason, setReason] = useState(user?.storeClosedReason || "maintenance");
  const [message, setMessage] = useState(user?.storeClosedMessage || "");
  const [reopenAt, setReopenAt] = useState(
    savedClosed && user?.storeReopenAt ? String(user.storeReopenAt).slice(0, 10) : "",
  );
  const [saving, setSaving] = useState(false);
  const r = REASONS.find((x) => x.value === reason) || REASONS[0];

  const save = async (nextClosed) => {
    setSaving(true);
    try {
      const res = await profileAPI.update(
        nextClosed
          ? {
              storeClosed: true,
              storeClosedReason: reason,
              storeClosedMessage: message,
              storeReopenAt: reopenAt || null,
            }
          : { storeClosed: false },
      );
      updateUser(res.data.user);
      setClosed(nextClosed);
      toast.success(
        nextClosed ? "Store closed — buyers will see your message" : "Your store is open again 🎉",
      );
    } catch (e) {
      toast.error(e.response?.data?.message || "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const onToggle = () => {
    if (closed) {
      if (savedClosed) save(false); // reopen right away
      else setClosed(false); // was only a draft
    } else {
      setClosed(true); // show the form; saved when they press Close store
    }
  };

  return (
    <div className={`card space-y-4 ${savedClosed ? "border border-warning/30" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-dark dark:text-white">
            🏪 Store {savedClosed ? "closed" : "open"}
          </h2>
          <p className="text-xs text-dark-400">
            {savedClosed
              ? "Buyers can browse, but can't order until you reopen."
              : "Close your store for a while — buyers will see your message."}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          disabled={saving}
          className={`w-12 h-6 rounded-full transition-all relative flex-shrink-0 ${
            !closed ? "bg-success" : "bg-gray-300 dark:bg-gray-600"
          }`}
          title={closed ? "Open store" : "Close store"}
        >
          <div
            className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all shadow ${
              !closed ? "left-6" : "left-0.5"
            }`}
          />
        </button>
      </div>

      {closed && (
        <div className="space-y-4 pt-3 border-t border-dark-100 dark:border-gray-700">
          <div>
            <label className="label">Reason</label>
            <div className="grid grid-cols-2 gap-2">
              {REASONS.map((x) => (
                <button
                  key={x.value}
                  type="button"
                  onClick={() => setReason(x.value)}
                  className={`p-3 rounded-xl border-2 text-left text-sm font-semibold transition-all ${
                    reason === x.value
                      ? "border-primary bg-primary-light text-primary"
                      : "border-dark-200 dark:border-gray-700 text-dark-400"
                  }`}
                >
                  {x.emoji} {x.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">
              Message to buyers <span className="text-dark-400 font-normal">(optional)</span>
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 200))}
              rows={2}
              placeholder={r.sample}
              className="input resize-none"
            />
            <div className="flex justify-between mt-1">
              <button
                type="button"
                onClick={() => setMessage(r.sample)}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Use suggested message
              </button>
              <span className="text-[11px] text-dark-400">{message.length}/200</span>
            </div>
          </div>

          <div>
            <label className="label">
              Back on <span className="text-dark-400 font-normal">(optional — reopens by itself)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                min={tomorrow()}
                value={reopenAt}
                onChange={(e) => setReopenAt(e.target.value)}
                className="input flex-1"
              />
              {reopenAt && (
                <button
                  type="button"
                  onClick={() => setReopenAt("")}
                  className="btn btn-ghost border border-dark-200 dark:border-gray-700 px-3"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="label">What buyers will see</label>
            <div className="bg-white rounded-2xl py-1 -mx-4">
              <StoreClosedBanner
                closed={{
                  emoji: r.emoji,
                  title: r.title,
                  message,
                  reopenAt: reopenAt || null,
                }}
              />
            </div>
          </div>

          <button
            onClick={() => save(true)}
            disabled={saving}
            className="btn btn-primary w-full"
          >
            {saving ? "Saving..." : savedClosed ? "Update message" : "Close store now"}
          </button>
        </div>
      )}
    </div>
  );
}