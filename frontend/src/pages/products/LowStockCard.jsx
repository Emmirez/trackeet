import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import toast from "react-hot-toast";
import { stockAlertAPI } from "../../services/api.js";

// Low-stock list + the store-wide alert level (products can override it)
export default function LowStockCard({ products = [] }) {
  const qc = useQueryClient();
  const [level, setLevel] = useState("");

  const { data } = useQuery({
    queryKey: ["stock-alert-settings"],
    queryFn: () => stockAlertAPI.getSettings().then((r) => r.data),
  });

  const storeLevel = data?.lowStockThreshold ?? 3;

  useEffect(() => {
    if (data) setLevel(String(data.lowStockThreshold));
  }, [data]);

  const { mutate: save, isPending } = useMutation({
    mutationFn: () => stockAlertAPI.updateSettings({ lowStockThreshold: Number(level) }),
    onSuccess: (r) => {
      qc.setQueryData(["stock-alert-settings"], { success: true, lowStockThreshold: r.data.lowStockThreshold });
      toast.success("Low-stock alert level saved");
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save"),
  });

  // One line per low product — or per low size when the product tracks stock per option
  const low = products
    .filter((p) => p.isActive && p.stockCount !== null && p.stockCount !== undefined)
    .flatMap((p) => {
      const lvl = p.lowStockAlert ?? storeLevel;
      const g = (p.variants || []).find((v) => v.trackStock && v.options?.length);
      if (g) {
        return g.options
          .map((o, i) => ({
            key: `${p._id}-${o}`,
            name: `${p.name} · ${o}`,
            stock: Math.max(0, Number(g.stock?.[i]) || 0),
          }))
          .filter((r) => r.stock <= lvl);
      }
      return p.stockCount <= lvl
        ? [{ key: p._id, name: p.name, stock: p.stockCount }]
        : [];
    })
    .sort((a, b) => a.stock - b.stock);

  const changed = level !== "" && Number(level) !== storeLevel;

  return (
    <div className={`card space-y-3 ${low.length ? "border border-danger/20 bg-danger-light/10" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="text-lg">{low.length ? "⚠️" : "📦"}</span>
        <h2 className={`font-bold ${low.length ? "text-danger" : "text-dark dark:text-white"}`}>
          {low.length ? `Low Stock (${low.length})` : "Stock Alerts"}
        </h2>
      </div>

      {low.length > 0 ? (
        <div className="space-y-2">
          {low.map((r) => (
            <div key={r.key} className="flex items-center justify-between">
              <p className="text-sm text-dark dark:text-white truncate flex-1">{r.name}</p>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full ml-2 flex-shrink-0 ${
                  r.stock <= 0 ? "bg-dark text-white" : "text-danger bg-danger-light"
                }`}
              >
                {r.stock <= 0 ? "Sold out" : `${r.stock} left`}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-dark-400">All products are well stocked ✅</p>
      )}

      <div className="flex items-center gap-2 pt-2 border-t border-dark-100 dark:border-gray-700">
        <Bell size={14} className="text-primary flex-shrink-0" />
        <p className="text-xs text-dark-500 dark:text-gray-400 flex-1">Alert me when stock is at or below</p>
        <input
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={level}
          onChange={(e) => setLevel(e.target.value.replace(/\D/g, ""))}
          className="input w-16 py-1.5 px-2 text-center text-sm"
        />
        {changed && (
          <button onClick={() => save()} disabled={isPending} className="btn btn-primary btn-sm">
            {isPending ? "..." : "Save"}
          </button>
        )}
      </div>
      <p className="text-[11px] text-dark-400">
        You'll get a dashboard and WhatsApp alert when a product drops to this level. You can set a different level
        on any product.
      </p>
    </div>
  );
}