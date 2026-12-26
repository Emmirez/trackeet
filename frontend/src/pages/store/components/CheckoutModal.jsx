import { useState, useMemo } from "react";
import { X, MapPin, Truck, Store as StoreIcon, Lock, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { checkoutAPI } from "../../../services/api.js";
import RoundedSelect from "../../../components/RoundedSelect.jsx";
import { NIGERIA_STATES } from "../../../utils/nigeriaStates.js";
import { fmtN, passPaystackFee, deliveryQuote } from "../../../utils/checkoutFees.js";
import { optimizeImg } from "../../../utils/image.js";

const SAVED_KEY = "trackeet_checkout_customer";

const loadSaved = () => {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
  } catch {
    return {};
  }
};

export default function CheckoutModal({ storeName, store, options, session, onClose }) {
  const saved = loadSaved();
  const { items, couponCode = null, couponDiscount = 0, fromCart = false } = session;

  const [name, setName] = useState(saved.name || "");
  const [phone, setPhone] = useState(saved.phone || "");
  const [email, setEmail] = useState(saved.email || "");
  const [method, setMethod] = useState(options.deliveryEnabled ? "delivery" : "pickup");
  const [state, setState] = useState(saved.state || "");
  const [zone, setZone] = useState("same_city");
  const [city, setCity] = useState(saved.city || "");
  const [address, setAddress] = useState(saved.address || "");
  const [landmark, setLandmark] = useState(saved.landmark || "");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = Math.min(couponDiscount || 0, subtotal);
  const sameState = method === "delivery" && state && state === options.storeState;

  const stateOptions = options.deliverOtherStates
    ? NIGERIA_STATES
    : NIGERIA_STATES.filter((s) => s === options.storeState);

  const quote = useMemo(
    () => deliveryQuote(options, { method, state, zone }, subtotal - discount),
    [options, method, state, zone, subtotal, discount],
  );

  const freeDelivery = !!options.freeDeliveryAbove && subtotal - discount >= options.freeDeliveryAbove;
  const amountDue = subtotal - discount + (quote.fee || 0);
  const { total, fee: processingFee } = passPaystackFee(amountDue);

  const handlePay = async () => {
    if (!name.trim()) return toast.error("Enter your name");
    if (phone.replace(/\D/g, "").length < 10) return toast.error("Enter a valid phone number");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error("Enter a valid email for your receipt");
    if (quote.error) return toast.error(quote.error);
    if (method === "delivery" && !address.trim()) return toast.error("Enter your delivery address");
    if (method === "delivery" && !sameState && !city.trim()) return toast.error("Enter your city");

    setPaying(true);
    try {
      localStorage.setItem(
        SAVED_KEY,
        JSON.stringify({ name, phone, email, state, city, address, landmark }),
      );
      const { data } = await checkoutAPI.initialize(storeName, {
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, variants: i.variants })),
        customer: { name: name.trim(), phone, email: email.trim() },
        delivery: {
          method,
          state: method === "delivery" ? state : "",
          zone: sameState ? zone : "",
          city: method === "delivery" ? (sameState && zone === "same_city" ? options.storeCity : city.trim()) : "",
          address: address.trim(),
          landmark: landmark.trim(),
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

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-5 py-4 border-b border-gray-100">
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

        <div className="p-5 space-y-5">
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
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name *" className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp number * (e.g. 0803 123 4567)" inputMode="tel" className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email * (for your receipt)" type="email" className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400" />
          </div>

          {/* Method */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-gray-700">How do you want to get it?</p>
            <div className="grid grid-cols-2 gap-2">
              {options.deliveryEnabled && (
                <button
                  type="button"
                  onClick={() => setMethod("delivery")}
                  className={`flex items-center gap-2 p-3 rounded-2xl border-2 text-sm font-bold transition-all ${method === "delivery" ? "border-purple-600 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-600"}`}
                >
                  <Truck size={18} /> Delivery
                </button>
              )}
              {options.pickupEnabled && (
                <button
                  type="button"
                  onClick={() => setMethod("pickup")}
                  className={`flex items-center gap-2 p-3 rounded-2xl border-2 text-sm font-bold transition-all ${method === "pickup" ? "border-purple-600 bg-purple-50 text-purple-700" : "border-gray-200 text-gray-600"}`}
                >
                  <StoreIcon size={18} /> Pickup · Free
                </button>
              )}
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

          {method === "delivery" && (
            <div className="space-y-3">
              <div>
                <p className="text-xs text-gray-500 mb-1">State</p>
                <RoundedSelect value={state} onChange={setState} options={stateOptions} placeholder="Select your state" />
              </div>

              {sameState && (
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

              {state && !(sameState && zone === "same_city") && (
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City / town *" className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400" />
              )}

              <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address *" rows={2} className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400 resize-none" />
              <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Nearest landmark (optional)" className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400" />
            </div>
          )}

          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the seller (optional)" className="w-full text-sm border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:border-purple-400" />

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
              <span>{quote.label || "Delivery"}</span>
              <span>{quote.error ? "—" : fmtN(quote.fee)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Payment processing</span>
              <span>{fmtN(processingFee)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-gray-200">
              <span className="font-bold text-gray-800">Total</span>
              <span className="text-xl font-black text-gray-800">{fmtN(total)}</span>
            </div>
          </div>

          {quote.error && method === "delivery" && state && (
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
            disabled={paying || (quote.error && !!state) || (method === "delivery" && !state)}
            className="w-full flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white py-4 rounded-2xl font-bold text-base transition-colors shadow-lg"
          >
            {paying ? <Loader2 size={18} className="animate-spin" /> : <Lock size={16} />}
            {paying ? "Opening Paystack..." : `Pay ${fmtN(total)}`}
          </button>
          <p className="text-[11px] text-gray-400 text-center">
            Secure payment by Paystack · Card, bank transfer or USSD
          </p>
        </div>
      </div>
    </div>
  );
}