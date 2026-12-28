import { createContext, useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { checkoutAPI } from "../../../services/api.js";
import CheckoutModal from "./CheckoutModal.jsx";
import { trackPixel } from "../../../utils/metaPixel.js";
import { CreditCard, Landmark, Smartphone, Lock, Truck, ShieldCheck } from "lucide-react";

const TICKER = [
  { icon: Lock, text: "Secure online payment" },
  { icon: CreditCard, text: "Pay with card" },
  { icon: Landmark, text: "Bank transfer" },
  { icon: Smartphone, text: "USSD" },
  { icon: Truck, text: "Delivery or free pickup" },
  { icon: ShieldCheck, img: "/paystack-icon.png", text: "Secured by Paystack" },
];

function PayTicker() {
  const half = [...TICKER, ...TICKER];
  const track = [...half, ...half];
  return (
    <div className="pay-ticker relative w-full overflow-hidden bg-[#F0FDF4] border-b border-emerald-100">
      <style>{`
        @keyframes payTicker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .pay-ticker-track { animation: payTicker 35s linear infinite; }
        .pay-ticker:hover .pay-ticker-track,
        .pay-ticker:active .pay-ticker-track { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) { .pay-ticker-track { animation: none; } }
      `}</style>

      <div className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-[#F0FDF4] to-transparent z-10" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#F0FDF4] to-transparent z-10" />

      <div className="pay-ticker-track flex w-max items-center py-2">
        {track.map(({ icon: Icon, img, text }, i) => (
          <span
            key={i}
            className="flex items-center gap-2 whitespace-nowrap text-[12px] sm:text-[13px] font-semibold text-emerald-900"
          >
            <span className="w-6 h-6 rounded-full bg-white shadow-sm ring-1 ring-emerald-100 flex items-center justify-center">
              {img ? (
                <img src={img} alt="" className="w-3.5 h-3.5 object-contain" />
              ) : (
                <Icon size={13} className="text-emerald-600" />
              )}
            </span>
            {text}
            <span className="mx-6 w-1.5 h-1.5 rounded-full bg-emerald-300" />
          </span>
        ))}
      </div>
    </div>
  );
}

const CheckoutContext = createContext({ enabled: false, openCheckout: () => {} });

// Wraps the storefront. Any component can call openCheckout(items) to start Paystack checkout.
// items: [{ productId, name, price, quantity, image, variants }]
export function CheckoutProvider({ storeName, store, children }) {
  const [session, setSession] = useState(null);

  const { data } = useQuery({
    queryKey: ["checkout-options", storeName],
    queryFn: () => checkoutAPI.getOptions(storeName).then((r) => r.data),
    enabled: !!storeName,
    staleTime: 60 * 1000,
  });

  const enabled = !!data?.enabled;

  const openCheckout = (items, extra = {}) => {
    if (!enabled || !items?.length) return;
    trackPixel("InitiateCheckout", {
      content_ids: items.map((i) => i.productId),
      num_items: items.reduce((s, i) => s + i.quantity, 0),
      value: items.reduce((s, i) => s + i.price * i.quantity, 0),
    });
    setSession({ items, ...extra });
  };

  return (
    <CheckoutContext.Provider value={{ enabled, openCheckout }}>
      {enabled && <PayTicker />}
      {children}
      {enabled && (
        <div className="w-full bg-white border-t border-gray-100 py-4 px-4 flex flex-col items-center gap-2 text-gray-500">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <ShieldCheck size={14} className="text-green-600" /> Secured by
            <img src="/paystack-icon.png" alt="" className="h-3.5 w-auto" />
            <b className="text-gray-700">Paystack</b>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="flex items-center gap-1"><CreditCard size={14} /> Card</span>
            <span className="flex items-center gap-1"><Landmark size={14} /> Transfer</span>
            <span className="flex items-center gap-1"><Smartphone size={14} /> USSD</span>
          </div>
        </div>
      )}
      {session && enabled && (
        <CheckoutModal
          storeName={storeName}
          store={store}
          options={data.options}
          session={session}
          onClose={() => setSession(null)}
        />
      )}
    </CheckoutContext.Provider>
  );
}

export const useCheckout = () => useContext(CheckoutContext);