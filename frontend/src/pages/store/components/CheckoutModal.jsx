import { useState, useMemo } from "react";
import { X, MapPin, Truck, Bus, Store as StoreIcon, Lock, Loader2, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { checkoutAPI } from "../../../services/api.js";
import RoundedSelect from "../../../components/RoundedSelect.jsx";
import { NIGERIA_STATES } from "../../../utils/nigeriaStates.js";
import { fmtN, checkoutTotal, deliveryQuote } from "../../../utils/checkoutFees.js";
import { optimizeImg } from "../../../utils/image.js";
import { useQuery } from "@tanstack/react-query";

const SAVED_KEY = "trackeet_checkout_customer";

const loadSaved = () => {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
  } catch {
    return {};
  }
};

const inputCls =
  "w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400";

// Fit the visible screen on phones (dvh ignores the space under the browser bar)
const MODAL_MAX_H =
  typeof CSS !== "undefined" && CSS.supports?.("height", "100dvh") ? "90dvh" : "85vh";

export default function CheckoutModal({ storeName, store, options: initialOptions, session, onClose }) {
  // Get the store's latest checkout settings without a page refresh
  const { data: latest } = useQuery({
    queryKey: ["checkout-options-live", storeName],
    queryFn: () => checkoutAPI.getOptions(storeName).then((r) => r.data),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const options = latest?.options || initialOptions;
  const saved = loadSaved();
  const { items, couponCode = null, couponDiscount = 0, fromCart = false } = session;

  const parkAvailable = !!options.parkPickupEnabled && !!options.storeState;

  const [name, setName] = useState(saved.name || "");
  const [phone, setPhone] = useState(saved.phone || "");
  const [email, setEmail] = useState(saved.email || "");
  const [method, setMethod] = useState(
    options.deliveryEnabled ? "delivery" : options.pickupEnabled ? "pickup" : "park",
  );
  const [state, setState] = useState(saved.state || "");
  const [zone, setZone] = useState("same_city");
  const [city, setCity] = useState(saved.city || "");
  const [address, setAddress] = useState(saved.address || "");
  const [landmark, setLandmark] = useState(saved.landmark || "");
  const [parkName, setParkName] = useState(saved.parkName || "");
  const [payRider, setPayRider] = useState(false);
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = Math.min(couponDiscount || 0, subtotal);
  const sameState = !!state && state === options.storeState;
  const needsState = method === "delivery" || method === "park";

  // Park pickup is only for other states
  const stateOptions =
    method === "park"
      ? NIGERIA_STATES.filter((s) => s !== options.storeState)
      : options.deliverOtherStates
        ? NIGERIA_STATES
        : NIGERIA_STATES.filter((s) => s === options.storeState);

  const quote = useMemo(
    () => deliveryQuote(options, { method, state, zone }, subtotal - discount),
    [options, method, state, zone, subtotal, discount],
  );

  const freeDelivery = !!options.freeDeliveryAbove && subtotal - discount >= options.freeDeliveryAbove;
  const canPayRider = method === "delivery" && !!options.payRiderEnabled && !quote.error && quote.fee > 0;
  const riderCash = canPayRider && payRider;

  const amountDue = subtotal - discount + (riderCash ? 0 : quote.fee || 0);
  const { total, fee: processingFee } = checkoutTotal(amountDue, options);
  const feeLabel =
    options.commissionPayer !== "customer"
      ? "Payment processing"
      : options.feePayer === "owner"
        ? "Service fee"
        : "Processing & service fee";

  const chooseMethod = (m) => {
    setMethod(m);
    setPayRider(false);
    if (m === "park" && state === options.storeState) setState("");
  };

  const handlePay = async () => {
    if (!name.trim()) return toast.error("Enter your name");
    if (phone.replace(/\D/g, "").length < 10) return toast.error("Enter a valid phone number");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error("Enter a valid email for your receipt");
    if (quote.error) return toast.error(quote.error);
    if (method === "delivery" && !address.trim()) return toast.error("Enter your delivery address");
    if (method === "delivery" && !sameState && !city.trim()) return toast.error("Enter your city");
    if (method === "park" && !parkName.trim()) return toast.error("Enter the park or terminal you'll collect from");

    setPaying(true);
    try {
      localStorage.setItem(
        SAVED_KEY,
        JSON.stringify({ name, phone, email, state, city, address, landmark, parkName }),
      );
      const { data } = await checkoutAPI.initialize(storeName, {
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, variants: i.variants })),
        customer: { name: name.trim(), phone, email: email.trim() },
        delivery: {
          method,
          state: needsState ? state : "",
          zone: method === "delivery" && sameState ? zone : "",
          city:
            method === "delivery"
              ? sameState && zone === "same_city"
                ? options.storeCity
                : city.trim()
              : method === "park"
                ? city.trim()
                : "",
          address: method === "delivery" ? address.trim() : "",
          landmark: method === "delivery" ? landmark.trim() : "",
          parkName: method === "park" ? parkName.trim() : "",
          payRider: riderCash,
        },
        couponCode,
        note: note.trim(),
      });
      if (fromCart) localStorage.setItem(`checkout_clear_cart_${storeName}`, data.reference);
      window.location.href = data.authorizationUrl;
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't start payment. Please try again.");
      setPaying(false);
    }
  };

  const methods = [
    options.deliveryEnabled && {
      key: "delivery",
      icon: Truck,
      title: "Home delivery",
      desc: "Delivered to your address",
    },
    parkAvailable && {
      key: "park",
      icon: Bus,
      title: "Park pickup (waybill)",
      desc: `Outside ${options.storeState} · collect at a motor park`,
    },
    options.pickupEnabled && {
      key: "pickup",
      icon: StoreIcon,
      title: "Pickup · Free",
      desc: options.storeCity ? `Collect from the store in ${options.storeCity}` : "Collect from the store",
    },
  ].filter(Boolean);

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
        style={{ maxHeight: MODAL_MAX_H }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — stays fixed at the top */}
        <div className="flex-shrink-0 bg-white flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-black text-gray-800">Checkout</h2>
            <p className="text-xs text-gray-400">{store?.name}</p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200"
          >
            <X size={18} className="text-gray-600" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
          {/* Items */}
          <div className="space-y-2">
            {items.map((i, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0">
                  {i.image && (
                    <img src={optimizeImg(i.image, 200)} alt={i.name} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-800 truncate">{i.name}</p>
                  <p className="text-xs text-gray-400">
                    Qty {i.quantity}
                    {i.variants &&
                      Object.entries(i.variants)
                        .filter(([, v]) => v)
                        .map(([k, v]) => ` · ${k}: ${v}`)
                        .join("")}
                  </p>
                </div>
                <p className="text-sm font-bold text-gray-800">{fmtN(i.price * i.quantity)}</p>
              </div>
            ))}
          </div>

          {/* Contact */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-gray-700">Your details</p>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name *" className={inputCls} />
            <div>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp number *" inputMode="tel" className={inputCls} />
              <p className="text-[11px] text-gray-400 mt-1 ml-2">e.g. 0803 123 4567 · for order updates</p>
            </div>
            <div>
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email *" type="email" className={inputCls} />
              <p className="text-[11px] text-gray-400 mt-1 ml-2">Paystack sends your receipt here</p>
            </div>
          </div>

          {/* Method */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-gray-700">How do you want to get it?</p>
            <div className="space-y-2">
              {methods.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => chooseMethod(m.key)}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition-all ${
                    method === m.key ? "border-purple-600 bg-purple-50" : "border-gray-200"
                  }`}
                >
                  <m.icon size={20} className={method === m.key ? "text-purple-700" : "text-gray-500"} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-bold ${method === m.key ? "text-purple-700" : "text-gray-700"}`}>{m.title}</p>
                    <p className="text-xs text-gray-400 truncate">{m.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {method === "pickup" && (
            <div className="flex items-start gap-2 bg-gray-50 rounded-2xl p-4">
              <MapPin size={16} className="text-purple-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-gray-700">Pickup address</p>
                <p className="text-sm text-gray-600">{options.pickupAddress}</p>
                <p className="text-xs text-gray-400 mt-1">We'll message you on WhatsApp when it's ready.</p>
              </div>
            </div>
          )}

          {needsState && (
            <div className="space-y-3">
              <div>
                <p className="text-xs text-gray-500 mb-1">{method === "park" ? "Your state" : "State"}</p>
                <RoundedSelect value={state} onChange={setState} options={stateOptions} placeholder="Select your state" />
              </div>

              {method === "delivery" && sameState && (
                <div className="grid grid-cols-1 gap-2">
                  {[
                    { key: "same_city", label: `Within ${options.storeCity}`, fee: options.sameCityFee },
                    { key: "same_state", label: `Another city in ${options.storeState}`, fee: options.sameStateFee },
                  ].map((z) => (
                    <button
                      key={z.key}
                      type="button"
                      onClick={() => setZone(z.key)}
                      className={`flex items-center justify-between p-3 rounded-2xl border-2 text-sm transition-all ${zone === z.key ? "border-purple-600 bg-purple-50" : "border-gray-200"}`}
                    >
                      <span className={`font-semibold ${zone === z.key ? "text-purple-700" : "text-gray-700"}`}>{z.label}</span>
                      <span className="font-bold text-gray-800">
                        {freeDelivery ? (
                          <>
                            <s className="text-gray-400 font-normal mr-1">{fmtN(z.fee)}</s>
                            <span className="text-green-600">Free</span>
                          </>
                        ) : (
                          fmtN(z.fee)
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {method === "delivery" && state && !(sameState && zone === "same_city") && (
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City / town *" className={inputCls} />
              )}

              {method === "delivery" && (
                <>
                  <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address *" rows={2} className={`${inputCls} resize-none`} />
                  <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Nearest landmark (optional)" className={inputCls} />
                </>
              )}

              {method === "park" && (
                <>
                  <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City / town (optional)" className={inputCls} />
                  <input
                    value={parkName}
                    onChange={(e) => setParkName(e.target.value)}
                    placeholder="Park or terminal * (e.g. Jibowu, Lagos)"
                    className={inputCls}
                  />
                  <p className="text-xs text-gray-400 -mt-1">
                    The store sends your order through a transport company or driver. You'll get the waybill number
                    or the driver's phone number on WhatsApp to collect it.
                  </p>
                </>
              )}

              {/* Pay the delivery fee now or to the rider */}
              {canPayRider && (
                <div className="space-y-2">
                  <p className="text-xs text-gray-500">Delivery fee ({fmtN(quote.fee)})</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: false, label: "Pay now", desc: "Add to this payment" },
                      { key: true, label: "Pay the rider", desc: "When it arrives" },
                    ].map((o) => (
                      <button
                        key={String(o.key)}
                        type="button"
                        onClick={() => setPayRider(o.key)}
                        className={`p-3 rounded-2xl border-2 text-left transition-all ${payRider === o.key ? "border-purple-600 bg-purple-50" : "border-gray-200"}`}
                      >
                        <p className={`text-sm font-bold ${payRider === o.key ? "text-purple-700" : "text-gray-700"}`}>{o.label}</p>
                        <p className="text-xs text-gray-400">{o.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the seller (optional)" className={inputCls} />

          {/* Summary */}
          <div className="bg-gray-50 rounded-2xl p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>{fmtN(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-green-600">
                <span>Discount ({couponCode})</span>
                <span>-{fmtN(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-gray-600">
              <span>{quote.label || (method === "park" ? "Park pickup" : "Delivery")}</span>
              <span>{quote.error ? "—" : riderCash ? "Pay rider" : fmtN(quote.fee)}</span>
            </div>
            {processingFee > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>{feeLabel}</span>
                <span>{fmtN(processingFee)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-gray-200">
              <span className="font-bold text-gray-800">Total</span>
              <span className="text-xl font-black text-gray-800">{fmtN(total)}</span>
            </div>
            {riderCash && (
              <p className="text-xs text-amber-700 pt-1">
                + {fmtN(quote.fee)} delivery fee — you pay the rider directly when your order arrives.
              </p>
            )}
          </div>

          {quote.error && needsState && state && (
            <p className="text-sm text-red-500 text-center">{quote.error}</p>
          )}

          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-2xl p-3">
            <span className="text-base leading-none">🏦</span>
            <p className="text-xs text-amber-900 leading-relaxed">
              <b>Paying by bank transfer?</b> Send <b>exactly {fmtN(total)}</b> (not more, not less) to the account
              Paystack shows you, within 30 minutes. A different amount or a late transfer won't complete your order
              and will be refunded to you automatically.
            </p>
          </div>

          <button
            onClick={handlePay}
            disabled={paying || (quote.error && !!state) || (needsState && !state)}
            className="w-full flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white py-4 rounded-2xl font-bold text-base transition-colors shadow-lg"
          >
            {paying ? <Loader2 size={18} className="animate-spin" /> : <Lock size={16} />}
            {paying ? "Opening Paystack..." : `Pay ${fmtN(total)}`}
          </button>
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-500">
            <ShieldCheck size={14} className="text-green-600 flex-shrink-0" />
            <span>Secure payment by</span>
            <img src="/paystack-icon.png" alt="" className="h-3.5 w-auto flex-shrink-0" />
            <b className="text-gray-700">Paystack</b>
            <span className="hidden sm:inline">· Card, bank transfer or USSD</span>
          </div>
        </div>
      </div>
    </div>
  );
}