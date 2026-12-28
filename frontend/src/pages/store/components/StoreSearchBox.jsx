import { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { Search, X, Package, ArrowRight } from "lucide-react";
import { matchesSearch } from "../../../utils/storeSearch.js";
import { optimizeImg } from "../../../utils/image.js";

const fmtN = (n) => "₦" + (n || 0).toLocaleString("en-NG");
const MAX = 6;

// Ranks matches: name starts with query → name contains query → other matches
const rank = (p, q) => {
  const name = (p.name || "").toLowerCase();
  if (name.startsWith(q)) return 0;
  if (name.split(/\s+/).some((w) => w.startsWith(q))) return 1;
  if (name.includes(q)) return 2;
  return 3;
};

export default function StoreSearchBox({
  value,
  onChange,
  products = [],
  onSelect,
  placeholder = "Search...",
  accent = "#7c3aed",
  dark = false,
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [box, setBox] = useState(null);
  const wrapRef = useRef(null);
  const listRef = useRef(null);

  const q = value.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!q) return [];
    return products
      .filter((p) => matchesSearch(p, value))
      .sort((a, b) => rank(a, q) - rank(b, q));
  }, [products, value, q]);

  const shown = matches.slice(0, MAX);

  // Position dropdown with fixed coords so header overflow can't clip it
  const place = () => {
    if (!wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    setBox({ top: r.bottom + 6, left: r.left, width: r.width });
  };

  useEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // Close on outside tap
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (
        !wrapRef.current?.contains(e.target) &&
        !listRef.current?.contains(e.target)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  useEffect(() => setActive(-1), [value]);

  const pick = (p) => {
    setOpen(false);
    wrapRef.current?.querySelector("input")?.blur();
    onSelect?.(p);
  };

  // Close list and scroll to the results below the header
  const seeAll = () => {
    setOpen(false);
    wrapRef.current?.querySelector("input")?.blur();
    const target = document.getElementById("store-results");
    const y = target
      ? target.getBoundingClientRect().top + window.scrollY - 12
      : wrapRef.current.getBoundingClientRect().bottom + window.scrollY + 12;
    window.scrollTo({ top: y, behavior: "smooth" });
  };

  const onKey = (e) => {
    if (!open || !q) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && shown[active]) pick(shown[active]);
      else seeAll();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  // Bold the part of the name that matches what was typed
  const highlight = (name = "") => {
    const i = name.toLowerCase().indexOf(q);
    if (i < 0 || !q) return name;
    return (
      <>
        {name.slice(0, i)}
        <b className="font-black text-gray-900">{name.slice(i, i + q.length)}</b>
        {name.slice(i + q.length)}
      </>
    );
  };

  const dropdown =
    open && q && box
      ? createPortal(
          <div
            ref={listRef}
            style={{ top: box.top, left: box.left, width: box.width }}
            className="fixed z-[60] bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden"
          >
            {shown.length === 0 ? (
              <div className="px-4 py-5 text-center">
                <p className="text-sm font-bold text-gray-700">
                  No match for "{value.trim()}"
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Try another word
                </p>
              </div>
            ) : (
              <>
                <div className="max-h-[60vh] overflow-y-auto">
                  {shown.map((p, i) => (
                    <button
                      key={p._id}
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => pick(p)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                        active === i ? "bg-gray-50" : "bg-white"
                      } ${i > 0 ? "border-t border-gray-50" : ""}`}
                    >
                      <div className="w-11 h-11 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0 flex items-center justify-center">
                        {p.images?.[0] ? (
                          <img
                            src={optimizeImg(p.images[0], 120)}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package size={18} className="text-gray-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-700 truncate">
                          {highlight(p.name)}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate">
                          {p.category || ""}
                          {!p.inStock && (
                            <span className="text-red-500 font-semibold">
                              {p.category ? " · " : ""}Out of stock
                            </span>
                          )}
                        </p>
                      </div>
                      <p
                        className="text-sm font-black flex-shrink-0"
                        style={{ color: accent }}
                      >
                        {fmtN(p.price)}
                      </p>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={seeAll}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-3 text-xs font-bold border-t border-gray-100 bg-gray-50 hover:bg-gray-100"
                  style={{ color: accent }}
                >
                  See all {matches.length} result{matches.length === 1 ? "" : "s"}
                  <ArrowRight size={13} />
                </button>
              </>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={wrapRef} className="relative">
      <Search
        size={16}
        className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
      />
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => q && setOpen(true)}
        onKeyDown={onKey}
        placeholder={placeholder}
        enterKeyHint="search"
        autoComplete="off"
        className={
          dark
            ? "w-full bg-white/10 text-white pl-11 pr-10 py-3 rounded-2xl text-sm font-medium outline-none placeholder:text-gray-400 border border-white/20"
            : "w-full bg-white text-gray-800 pl-11 pr-10 py-3 rounded-2xl text-sm font-medium shadow-lg outline-none placeholder:text-gray-400"
        }
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            setOpen(false);
          }}
          className={`absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center ${dark ? "bg-white/20 hover:bg-white/30" : "bg-gray-100 hover:bg-gray-200"}`}
          aria-label="Clear search"
        >
          <X size={12} className={dark ? "text-white" : "text-gray-500"} />
        </button>
      )}
      {dropdown}
    </div>
  );
}