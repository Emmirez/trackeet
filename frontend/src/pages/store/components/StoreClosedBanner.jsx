// Shown at the top of the store while the owner has it closed
export default function StoreClosedBanner({ closed, onContact }) {
  if (!closed) return null;
  const date = closed.reopenAt
    ? new Date(closed.reopenAt).toLocaleDateString("en-NG", {
        weekday: "short",
        day: "numeric",
        month: "short",
      })
    : null;

  return (
    <div className="mx-4 mt-3 mb-1 rounded-3xl overflow-hidden border border-amber-200 bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 shadow-sm">
      <div className="p-4 flex gap-3 items-start">
        <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-2xl flex-shrink-0">
          {closed.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-black uppercase tracking-wider text-amber-600">
            Store closed for now
          </p>
          <p className="font-black text-gray-800 leading-snug">{closed.title}</p>
          {closed.message && (
            <p className="text-sm text-gray-600 mt-1">{closed.message}</p>
          )}
          <p className="text-xs font-bold text-gray-700 mt-2">
            {date ? `⏰ Back on ${date}` : "⏰ We'll be back soon"}
          </p>
        </div>
      </div>
      <div className="px-4 pb-4 flex items-center gap-2">
        <p className="text-[11px] text-gray-500 flex-1">
          You can browse — ordering opens when we're back.
        </p>
        {onContact && (
          <button
            onClick={onContact}
            className="text-xs font-bold text-white bg-green-500 hover:bg-green-600 px-3 py-2 rounded-xl flex-shrink-0"
          >
            💬 Chat with us
          </button>
        )}
      </div>
    </div>
  );
}