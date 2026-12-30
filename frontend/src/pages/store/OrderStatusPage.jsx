import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, XCircle, MapPin, Truck } from "lucide-react";
import { checkoutAPI } from "../../services/api.js";
import { fmtN } from "../../utils/checkoutFees.js";
import { optimizeImg } from "../../utils/image.js";
import OrderProgress from "./components/OrderProgress.jsx";
import toast from "react-hot-toast";
import { initMetaPixel, trackPixel } from "../../utils/metaPixel.js";

// Paystack sends the customer here after paying: /store/:storeName/order/:reference
export default function OrderStatusPage() {
  const { storeName, reference } = useParams();
  const [tries, setTries] = useState(0);
  const [resuming, setResuming] = useState(false);
  // Paystack adds ?trxref=... when it sends the customer back
  const fromPaystack = new URLSearchParams(window.location.search).has("trxref");

  const resumePayment = async () => {
    setResuming(true);
    try {
      const { data: r } = await checkoutAPI.resume(reference);
      if (r.paid) return window.location.reload();
      window.location.href = r.authorizationUrl;
    } catch (e) {
      toast.error(e.response?.data?.message || "Couldn't start payment. Please try again.");
      setResuming(false);
    }
  };

  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["order-status", reference, tries],
    queryFn: () => checkoutAPI.verify(reference).then((r) => r.data),
    retry: 1,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: (q) =>
      q.state.data?.paid && !["delivered", "cancelled"].includes(q.state.data?.order?.status) ? 20000 : false,
  });

  // Payment can take a few seconds to confirm — check again a few times
  useEffect(() => {
    if (data && !data.paid && !data.expired && fromPaystack && tries < 5) {
      const t = setTimeout(() => setTries((n) => n + 1), 3000);
      return () => clearTimeout(t);
    }
  }, [data, tries]);

  // Report the purchase to the store's Meta Pixel (once per order)
  useEffect(() => {
    if (!data?.paid || !data.store?.metaPixelId) return;
    const key = `pixel_purchase_${data.order.orderNumber}`;
    if (localStorage.getItem(key)) return;
    initMetaPixel(data.store.metaPixelId);
    const sent = trackPixel("Purchase", {
      value: data.order.grandTotal,
      num_items: data.order.items.reduce((s, i) => s + i.quantity, 0),
      content_type: "product",
    });
    if (sent) localStorage.setItem(key, "1");
  }, [data]);

  // Empty the cart once the order is paid
  useEffect(() => {
    if (!data?.paid) return;
    const key = `checkout_clear_cart_${storeName}`;
    if (localStorage.getItem(key) === reference) {
      localStorage.removeItem(`cart_${storeName}`);
      localStorage.removeItem(key);
    }
  }, [data, storeName, reference]);

  const order = data?.order;
  const stillChecking = data && !data.paid && !data.expired && fromPaystack && tries < 5;

  return (
    <div className="min-h-screen bg-gray-50 flex items-start sm:items-center justify-center p-4 font-poppins">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-sm p-6 space-y-5 my-6">
        {(isLoading || stillChecking) && (
          <div className="text-center py-8">
            <div className="w-12 h-12 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="font-bold text-gray-800">Confirming your payment...</p>
            <p className="text-sm text-gray-400 mt-1">This takes a few seconds.</p>
          </div>
        )}

        {isError && !data && (
          <div className="text-center py-6">
            <XCircle size={56} className="text-red-500 mx-auto mb-3" />
            <p className="font-black text-gray-800 text-lg">Order not found</p>
            <p className="text-sm text-gray-500 mt-1">If you were charged, please contact the store.</p>
          </div>
        )}

        {data && !stillChecking && (
          <>
            <div className="text-center">
              {data.paid ? (
                <CheckCircle2 size={60} className="text-green-500 mx-auto mb-3" />
              ) : (
                <Clock size={60} className="text-amber-500 mx-auto mb-3" />
              )}
              <h1 className="text-xl font-black text-gray-800">
                {!data.paid
                  ? data.expired
                    ? "Order expired"
                    : "Payment not confirmed yet"
                  : order.status === "confirmed"
                    ? "Payment successful!"
                    : "Your order"}
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                {data.paid
                  ? `Thank you, ${order.customerName?.split(" ")[0]}! Your receipt has been sent to your WhatsApp.`
                  : "If you completed payment, it may take a minute — refresh this page shortly. Paid by transfer? It only goes through if you sent the exact amount within 30 minutes; otherwise Paystack refunds it to you automatically."}
              </p>
              <p className="text-xs font-bold text-purple-600 mt-2">Order {order.orderNumber}</p>
            </div>

            {data.paid && <OrderProgress order={order} />}

            {!data.paid && !data.expired && (
              <button
                onClick={resumePayment}
                disabled={resuming}
                className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white py-4 rounded-2xl font-bold text-base transition-colors shadow-lg"
              >
                {resuming ? "Opening Paystack..." : `Complete payment — ${fmtN(order.grandTotal)}`}
              </button>
            )}

            {!data.paid && data.expired && (
              <div className="bg-red-50 rounded-2xl p-4 text-center">
                <p className="text-sm font-bold text-red-700">This order has expired</p>
                <p className="text-xs text-red-600 mt-1">It wasn't paid within 48 hours. Please place a new order.</p>
              </div>
            )}

            <div className="space-y-2">
              {order.items.map((i, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0">
                    {i.image && <img src={optimizeImg(i.image, 200)} alt={i.name} className="w-full h-full object-cover" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-800 truncate">{i.name}</p>
                    <p className="text-xs text-gray-400">
                      Qty {i.quantity}
                      {i.attributes &&
                        Object.entries(i.attributes)
                          .map(([k, v]) => ` · ${k}: ${v}`)
                          .join("")}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-gray-800">{fmtN(i.total)}</p>
                </div>
              ))}
            </div>

            <div className="bg-gray-50 rounded-2xl p-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>{fmtN(order.subtotal)}</span></div>
              {order.discount > 0 && (
                <div className="flex justify-between text-green-600"><span>Discount</span><span>-{fmtN(order.discount)}</span></div>
              )}
              <div className="flex justify-between text-gray-600">
                <span>{order.deliveryLabel || "Delivery"}</span>
                <span>{order.riderFee > 0 ? "Pay rider" : fmtN(order.deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-gray-600"><span>Payment processing</span><span>{fmtN(order.processingFee)}</span></div>
              <div className="flex justify-between pt-2 border-t border-gray-200">
                <span className="font-bold text-gray-800">{data.paid ? "Total paid" : "Total"}</span>
                <span className="text-lg font-black text-gray-800">{fmtN(order.grandTotal)}</span>
              </div>
            </div>

            {order.deliveryAddress && (
              <div className="flex items-start gap-2 text-sm text-gray-600">
                {order.deliveryMethod === "pickup" ? (
                  <MapPin size={16} className="text-purple-600 mt-0.5 flex-shrink-0" />
                ) : (
                  <Truck size={16} className="text-purple-600 mt-0.5 flex-shrink-0" />
                )}
                <span>
                  <b>
                    {order.deliveryMethod === "pickup"
                      ? "Pickup at: "
                      : order.deliveryMethod === "park"
                        ? "Collect at park: "
                        : "Delivering to: "}
                  </b>
                  {order.deliveryAddress}
                </span>
              </div>
            )}

            {order.riderFee > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-900">
            🛵 You'll pay <b>{fmtN(order.riderFee)}</b> delivery fee to the rider directly when your order arrives.  
              </div>
            )}

            {(order.waybillNumber || order.driverPhone) && (
              <div className="bg-purple-50 border border-purple-100 rounded-2xl p-3 text-sm text-gray-700 space-y-1">
                {order.waybillNumber && (
                  <p>
                    🧾 <b>Waybill no:</b> {order.waybillNumber}
                  </p>
                )}
                {order.driverPhone && (
                  <p>
                    📞 <b>Contact number:</b>{" "}
                    <a href={`tel:${order.driverPhone}`} className="text-purple-700 font-semibold">
                      {order.driverPhone}
                    </a>
                  </p>
                )}
                {order.courier && <p>🚐 {order.courier}</p>}
                <p className="text-xs text-gray-500">
                  {order.waybillNumber
                    ? "Show the waybill number at the park to collect your order."
                    : "Call the number above to collect your order when it gets to your city."}
                </p>
              </div>
            )}
          </>
        )}

        <Link
          to={`/store/${storeName}`}
          className="block w-full text-center bg-purple-600 hover:bg-purple-700 text-white py-3.5 rounded-2xl font-bold transition-colors"
        >
          {data && !data.paid && !stillChecking ? "Back to store" : "Continue shopping"}
        </Link>
      </div>
    </div>
  );
}