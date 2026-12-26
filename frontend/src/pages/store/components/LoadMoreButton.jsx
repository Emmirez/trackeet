import { ChevronDown } from "lucide-react";

// Rounded "Load more" button shown under a store's product list.
export default function LoadMoreButton({
  hasMore,
  onClick,
  shown,
  total,
  color = "#6C38FF",
  dark = false,
  className = "",
}) {
  if (!hasMore) return null;

  return (
    <div className={`flex flex-col items-center gap-2 pt-4 pb-2 ${className}`}>
      <button
        type="button"
        onClick={onClick}
        className={`flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold border-2 transition-all active:scale-95 ${
          dark ? "bg-white/5 hover:bg-white/10" : "bg-white hover:shadow-md"
        }`}
        style={{ borderColor: color, color }}
      >
        Load more
        <ChevronDown size={16} />
      </button>
      <p className={`text-xs ${dark ? "text-gray-400" : "text-gray-500"}`}>
        Showing {shown} of {total} items
      </p>
    </div>
  );
}