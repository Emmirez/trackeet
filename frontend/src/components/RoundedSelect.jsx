import { useState, useRef, useEffect } from "react";
import { ChevronDown, Search, Check } from "lucide-react";

// Rounded, searchable dropdown (replaces native <select>)
// options: ["Lagos", ...] or [{ value: "058", label: "GTBank" }, ...]
export default function RoundedSelect({
  value,
  onChange,
  options = [],
  placeholder = "Select...",
  searchable,
  disabled = false,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef(null);

  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const selected = items.find((o) => o.value === value);
  const showSearch = searchable ?? items.length > 8;
  const filtered = query
    ? items.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : items;

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border text-sm text-left transition-colors bg-white dark:bg-surface ${
          open ? "border-purple-500 ring-2 ring-purple-100 dark:ring-purple-900/40" : "border-gray-200 dark:border-gray-700"
        } ${disabled ? "opacity-50 cursor-not-allowed" : "hover:border-purple-400"}`}
      >
        <span className={selected ? "text-gray-800 dark:text-white font-medium truncate" : "text-gray-400 truncate"}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`text-gray-400 flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute z-[80] mt-2 w-full bg-white dark:bg-surface border border-gray-100 dark:border-gray-700 rounded-2xl shadow-xl overflow-hidden">
          {showSearch && (
            <div className="p-2 border-b border-gray-100 dark:border-gray-700">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-dark text-sm outline-none text-gray-800 dark:text-white"
                />
              </div>
            </div>
          )}
          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 && (
              <p className="px-4 py-3 text-sm text-gray-400">No matches</p>
            )}
            {filtered.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  onChange(o.value, o);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm text-left transition-colors ${
                  o.value === value
                    ? "bg-purple-50 dark:bg-purple-900/20 text-purple-600 font-semibold"
                    : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-dark"
                }`}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && <Check size={14} className="flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}