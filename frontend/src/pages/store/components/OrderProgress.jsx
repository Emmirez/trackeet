import { CheckCircle2, CreditCard, ChefHat, Truck, MapPin, PackageCheck, XCircle } from "lucide-react";
import dayjs from "dayjs";

// Progress tracker for a paid store order (pickup or delivery)
const PICKUP = [
  { key: "confirmed", label: "Payment confirmed", icon: CreditCard },
  { key: "processing", label: "Preparing your order", icon: ChefHat },
  { key: "ready", label: "Ready for pickup", icon: MapPin },
  { key: "delivered", label: "Collected", icon: PackageCheck },
];

const DELIVERY = [
  { key: "confirmed", label: "Payment confirmed", icon: CreditCard },
  { key: "processing", label: "Preparing your order", icon: ChefHat },
  { key: "shipped", label: "On the way", icon: Truck },
  { key: "delivered", label: "Delivered", icon: PackageCheck },
];

// When each step happened (newer orders keep a history; older ones use the saved dates)
const stepTime = (order, key) => {
  const hit = [...(order.statusHistory || [])].reverse().find((h) => h.status === key);
  if (hit) return hit.at;
  if (key === "confirmed") return order.paymentDate;
  if (key === "shipped") return order.shippedAt;
  if (key === "delivered") return order.deliveredAt;
  return null;
};

export default function OrderProgress({ order }) {
  if (order.status === "cancelled") {
    return (
      <div className="flex items-start gap-3 bg-red-50 rounded-2xl p-4">
        <XCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-red-700">Order cancelled</p>
          <p className="text-xs text-red-600 mt-0.5">Please contact the store if you have any questions.</p>
        </div>
      </div>
    );
  }

  const steps = order.deliveryMethod === "pickup" ? PICKUP : DELIVERY;
  const current = Math.max(0, steps.findIndex((s) => s.key === order.status));

  return (
    <div className="bg-gray-50 rounded-2xl p-4">
      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Order progress</p>
      {steps.map((step, i) => {
        const done = i <= current;
        const active = i === current && order.status !== "delivered";
        const at = done ? stepTime(order, step.key) : null;
        const Icon = step.icon;
        return (
          <div key={step.key} className="flex items-start gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  done ? (active ? "bg-purple-600" : "bg-green-100") : "bg-white border border-gray-200"
                }`}
              >
                <Icon size={16} className={done ? (active ? "text-white" : "text-green-600") : "text-gray-300"} />
              </div>
              {i < steps.length - 1 && (
                <div className={`w-0.5 h-6 my-1 ${i < current ? "bg-green-300" : "bg-gray-200"}`} />
              )}
            </div>
            <div className="flex-1 pt-1.5">
              <p className={`text-sm font-bold ${done ? "text-gray-800" : "text-gray-400"}`}>
                {step.label}
                {active && <span className="ml-2 text-[10px] font-bold text-purple-600 uppercase">Now</span>}
              </p>
              {at && <p className="text-xs text-gray-400">{dayjs(at).format("D MMM YYYY, h:mm A")}</p>}
            </div>
            {done && !active && <CheckCircle2 size={16} className="text-green-500 flex-shrink-0 mt-2" />}
          </div>
        );
      })}
    </div>
  );
}