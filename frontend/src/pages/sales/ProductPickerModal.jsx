import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X, Package, ArrowLeft } from "lucide-react";
import { productAPI } from "../../services/api.js";
import { fmt } from "../../utils/helpers.js";
import { optimizeImg } from "../../utils/image.js";

// Pick one of your products for a Quick Sale (fills name + price and links stock)
// onPick(product, option) — option is the chosen size when the product tracks stock per size
export default function ProductPickerModal({ onPick, onClose }) {
  const [search, setSearch] = useState("");
  const [sizeFor, setSizeFor] = useState(null); // product waiting for a size choice

  const trackedOf = (p) => (p?.variants || []).find((v) => v.trackStock && v.options?.length);
  const choose = (p) => (trackedOf(p) ? setSizeFor(p) : onPick(p, null));

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products-picker"],
    queryFn: () => productAPI.getAll().then((r) => r.data.products || []),
    staleTime: 30 * 1000,
  });

  const list = products
    .filter((p) => p.isActive !== false)
    .filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white dark:bg-surface rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-dark-100 dark:border-gray-700 flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your products..."
              className="input pl-9 py-2"
            />
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-dark">
            <X size={18} className="text-dark-400" />
          </button>
        </div>

        {sizeFor && (
          <div className="overflow-y-auto flex-1">
            <div className="p-4 flex items-center gap-3 border-b border-dark-100 dark:border-gray-700">
              <button
                onClick={() => setSizeFor(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-dark"
              >
                <ArrowLeft size={16} className="text-dark-400" />
              </button>
              <div className="min-w-0">
                <p className="text-sm font-bold text-dark dark:text-white truncate">{sizeFor.name}</p>
                <p className="text-xs text-dark-400">Which {trackedOf(sizeFor).name}?</p>
              </div>
            </div>
            <div className="p-4 grid grid-cols-3 gap-2">
              {trackedOf(sizeFor).options.map((o, i) => {
                const left = Math.max(0, Number(trackedOf(sizeFor).stock?.[i]) || 0);
                return (
                  <button
                    key={o}
                    onClick={() => onPick(sizeFor, o)}
                    className={`p-3 rounded-xl border-2 text-center transition-all hover:border-primary ${
                      left === 0
                        ? "border-dark-100 dark:border-gray-800 opacity-60"
                        : "border-dark-200 dark:border-gray-700"
                    }`}
                  >
                    <p className="text-sm font-bold text-dark dark:text-white">{o}</p>
                    <p
                      className={`text-[11px] font-semibold ${
                        left === 0 ? "text-dark-400" : left <= 3 ? "text-danger" : "text-success"
                      }`}
                    >
                      {left === 0 ? "Sold out" : `${left} left`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className={`overflow-y-auto flex-1 ${sizeFor ? "hidden" : ""}`}>
          {isLoading && <p className="p-6 text-center text-sm text-dark-400">Loading products...</p>}
          {!isLoading && list.length === 0 && (
            <div className="p-8 text-center">
              <Package size={32} className="text-dark-200 mx-auto mb-2" />
              <p className="text-sm text-dark-400">No products found</p>
            </div>
          )}
          {list.map((p) => {
            const out = p.stockCount !== null && p.stockCount !== undefined && p.stockCount <= 0;
            return (
              <button
                key={p._id}
                onClick={() => choose(p)}
                className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800/20 text-left border-b border-dark-100/60 dark:border-gray-800"
              >
                <div className="w-11 h-11 rounded-xl bg-gray-100 dark:bg-dark overflow-hidden flex-shrink-0">
                  {p.images?.[0] && (
                    <img src={optimizeImg(p.images[0], 200)} alt={p.name} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-dark dark:text-white truncate">{p.name}</p>
                  <p className="text-xs text-dark-400">{fmt.naira(p.price)}</p>
                </div>
                {p.stockCount !== null && p.stockCount !== undefined && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                      out ? "bg-dark text-white" : p.stockCount <= 3 ? "bg-danger-light text-danger" : "bg-success-light text-green-800"
                    }`}
                  >
                    {out ? "Out of stock" : `${p.stockCount} in stock`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}