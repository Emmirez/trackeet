import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Truck, MapPin, Phone, Settings2, ShoppingBag } from "lucide-react";
import toast from "react-hot-toast";
import dayjs from "dayjs";
import { checkoutAPI } from "../../services/api.js";
import { fmtN } from "../../utils/checkoutFees.js";
import { optimizeImg } from "../../utils/image.js";
import CheckoutSettingsPanel from "./CheckoutSettingsPanel.jsx";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "confirmed", label: "New" },
  { key: "processing", label: "Processing" },
  { key: "ready", label: "Ready" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS_STYLE = {
  confirmed: { label: "New", cls: "bg-primary-light text-primary" },
  processing: { label: "Processing", cls: "bg-info-light text-blue-800" },
  ready: { label: "Ready for pickup", cls: "bg-warning-light text-yellow-800" },
  shipped: { label: "Shipped", cls: "bg-warning-light text-yellow-800" },
  delivered: { label: "Completed", cls: "bg-success-light text-green-800" },
  cancelled: { label: "Cancelled", cls: "bg-gray-100 text-gray-500" },
};

// Next step button for each status
const nextAction = (o) => {
  if (o.status === "confirmed") return { status: "processing", label: "Start processing" };
  if (o.status === "processing")
    return o.deliveryMethod === "pickup"
      ? { status: "ready", label: "Ready for pickup" }
      : { status: "shipped", label: "Mark as shipped" };
  if (o.status === "ready") return { status: "delivered", label: "Mark as collected" };
  if (o.status === "shipped") return { status: "delivered", label: "Mark as delivered" };
  return null;
};

function CancelModal({ order, onConfirm, onClose, loading }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-surface rounded-2xl w-full max-w-sm p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-dark dark:text-white">Cancel order {order.orderNumber}?</h3>
        <p className="text-sm text-dark-400">
          The customer will be told on WhatsApp. Cancelling does <b>not</b> refund automatically — contact Trackeet
          support to refund {fmtN(order.grandTotal)} to the customer.
        </p>
        <div className="flex gap-2">
          <button onClick={onClose} className="btn btn-ghost flex-1">Keep order</button>
          <button onClick={onConfirm} disabled={loading} className="btn btn-danger flex-1">
            {loading ? "Cancelling..." : "Cancel order"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function StoreOrdersPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("orders");
  const [filter, setFilter] = useState("all");
  const [cancelling, setCancelling] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["store-orders", filter],
    queryFn: () => checkoutAPI.getOrders(filter).then((r) => r.data),
    enabled: tab === "orders",
    refetchInterval: 30000,
  });

  const { mutate: updateStatus, isPending, variables } = useMutation({
    mutationFn: ({ id, status }) => checkoutAPI.updateOrderStatus(id, status),
    onSuccess: () => {
      toast.success("Order updated — customer notified on WhatsApp");
      setCancelling(null);
      qc.invalidateQueries({ queryKey: ["store-orders"] });
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't update order"),
  });

  const orders = data?.orders || [];
  const stats = data?.stats || { total: 0, open: 0, earned: 0 };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="section-header">
        <h1 className="page-title">Store Orders</h1>
      </div>

      <div className="flex gap-2">
        {[
          { key: "orders", label: "Orders", icon: ShoppingBag },
          { key: "settings", label: "Delivery & Payments", icon: Settings2 },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              tab === t.key ? "bg-primary text-white shadow-md" : "bg-white dark:bg-surface text-dark-500 dark:text-gray-400 shadow-sm"
            }`}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      {tab === "settings" ? (
        <CheckoutSettingsPanel />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="card py-3 text-center">
              <p className="font-black text-dark dark:text-white text-lg">{stats.total}</p>
              <p className="text-xs text-dark-400">Paid orders</p>
            </div>
            <div className="card py-3 text-center">
              <p className="font-black text-primary text-lg">{stats.open}</p>
              <p className="text-xs text-dark-400">To fulfil</p>
            </div>
            <div className="card py-3 text-center">
              <p className="font-black text-success truncate" style={{ fontSize: "clamp(12px,3.5vw,18px)" }}>
                {fmtN(stats.earned)}
              </p>
              <p className="text-xs text-dark-400">You earned</p>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex-shrink-0 transition-all ${
                  filter === f.key ? "bg-dark text-white dark:bg-white dark:text-dark" : "bg-white dark:bg-surface text-dark-500 dark:text-gray-400 shadow-sm"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="card text-center py-10 text-dark-400 text-sm">Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="card text-center py-12">
              <Package size={40} className="text-dark-200 mx-auto mb-3" />
              <p className="font-bold text-dark dark:text-white">No paid orders yet</p>
              <p className="text-sm text-dark-400 mt-1">
                When customers pay on your store, their orders show up here.
              </p>
              <button onClick={() => setTab("settings")} className="btn btn-secondary btn-sm mt-4">
                Set up delivery & payments
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((o) => {
                const st = STATUS_STYLE[o.status] || { label: o.status, cls: "bg-gray-100 text-gray-600" };
                const next = nextAction(o);
                const busy = isPending && variables?.id === o._id;
                return (
                  <div key={o._id} className="card-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-dark dark:text-white">{o.orderNumber}</p>
                        <p className="text-xs text-dark-400">{dayjs(o.createdAt).format("D MMM YYYY, h:mm A")}</p>
                      </div>
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                    </div>

                    <div className="space-y-2">
                      {o.items.map((i, idx) => (
                        <div key={idx} className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-dark overflow-hidden flex-shrink-0">
                            {i.image && <img src={optimizeImg(i.image, 200)} alt={i.name} className="w-full h-full object-cover" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-dark dark:text-white truncate">{i.name}</p>
                            <p className="text-xs text-dark-400">
                              x{i.quantity}
                              {i.attributes &&
                                Object.entries(i.attributes)
                                  .map(([k, v]) => ` · ${k}: ${v}`)
                                  .join("")}
                            </p>
                          </div>
                          <p className="text-sm font-semibold text-dark dark:text-white">{fmtN(i.total)}</p>
                        </div>
                      ))}
                    </div>

                    <div className="bg-gray-50 dark:bg-dark rounded-xl p-3 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 text-dark dark:text-white">
                        <Phone size={12} className="text-dark-400" />
                        <span className="font-semibold">{o.customerName}</span>
                        <a href={`https://wa.me/${o.customerPhone}`} target="_blank" rel="noreferrer" className="text-success font-semibold">
                          +{o.customerPhone}
                        </a>
                      </div>
                      <div className="flex items-start gap-2 text-dark-500 dark:text-gray-400">
                        {o.deliveryMethod === "pickup" ? (
                          <MapPin size={12} className="mt-0.5 flex-shrink-0" />
                        ) : (
                          <Truck size={12} className="mt-0.5 flex-shrink-0" />
                        )}
                        <span>
                          <b>{o.deliveryLabel || (o.deliveryMethod === "pickup" ? "Pickup" : "Delivery")}</b>
                          {o.deliveryMethod !== "pickup" && o.deliveryAddress ? ` — ${o.deliveryAddress}` : ""}
                          {o.deliveryNote ? ` (${o.deliveryNote})` : ""}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-dark-400">
                        Customer paid {fmtN(o.grandTotal)}
                      </span>
                      <span className="font-bold text-success">You get {fmtN(o.vendorAmount)}</span>
                    </div>

                    {(next || !["delivered", "cancelled"].includes(o.status)) && (
                      <div className="flex gap-2">
                        {!["delivered", "cancelled"].includes(o.status) && (
                          <button onClick={() => setCancelling(o)} className="btn btn-ghost btn-sm hover:text-danger">
                            Cancel
                          </button>
                        )}
                        {next && (
                          <button
                            onClick={() => updateStatus({ id: o._id, status: next.status })}
                            disabled={busy}
                            className="btn btn-primary btn-sm flex-1"
                          >
                            {busy ? "Updating..." : next.label}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {cancelling && (
        <CancelModal
          order={cancelling}
          loading={isPending}
          onClose={() => setCancelling(null)}
          onConfirm={() => updateStatus({ id: cancelling._id, status: "cancelled" })}
        />
      )}
    </div>
  );
}