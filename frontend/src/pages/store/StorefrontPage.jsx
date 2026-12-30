import { useParams } from "react-router-dom";
import { optimizeImg } from "../../utils/image.js";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { productAPI } from "../../services/api.js";
import { initMetaPixel, trackPixel } from "../../utils/metaPixel.js";

import FashionStore from "./themes/FashionStore.jsx";
import FoodStore from "./themes/FoodStore.jsx";
import BeautyStore from "./themes/BeautyStore.jsx";
import PharmacyStore from "./themes/PharmacyStore.jsx";
import ElectronicsStore from "./themes/ElectronicsStore.jsx";
import FurnitureStore from "./themes/FurnitureStore.jsx";
import HomeServicesStore from "./themes/HomeServicesStore.jsx";
import PrintingStore from "./themes/PrintingStore.jsx";
import FreelanceStore from "./themes/FreelanceStore.jsx";
import GroceryStore from "./themes/GroceryStore.jsx";
import GeneralStore from "./themes/GeneralStore.jsx";
import POSStore from "./themes/POSStore.jsx";
import { Helmet } from "react-helmet-async";
import { CartProvider, useCart } from "../../context/CartContext.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import FloatingCart from "./components/FloatingCart.jsx";
import {
  addRecentlyViewed,
  getRecentlyViewed,
} from "../../utils/recentlyViewed.js";
import StoreProductModal from "./components/StoreProductModal.jsx";
import { X, ExternalLink } from "lucide-react";
import StoreBanner from "./components/StoreBanner.jsx";
import StoreClosedBanner from "./components/StoreClosedBanner.jsx";
import { CheckoutProvider } from "./components/CheckoutContext.jsx";
import {
  WishlistProvider,
  useWishlist,
} from "../../context/WishlistContext.jsx";
import WishlistDrawer from "./components/WishlistDrawer.jsx";
import BottomNav from "./components/BottomNav.jsx";
import OrderTrackingModal from "./components/OrderTrackingModal.jsx";
import { trackingAPI } from "../../services/api.js";
import { subscriberAPI } from "../../services/api.js";
import toast from "react-hot-toast";
import StoreFaq from "./components/StoreFaq.jsx";

const STORE_THEMES = {
  fashion: FashionStore,
  food: FoodStore,
  beauty: BeautyStore,
  pharmacy: PharmacyStore,
  electronics: ElectronicsStore,
  general: GeneralStore,
  grocery: GroceryStore,
  furniture: FurnitureStore,
  home_services: HomeServicesStore,
  printing: PrintingStore,
  freelance: FreelanceStore,
  pos: POSStore,
};

const fmtN = (n) => "₦" + (n || 0).toLocaleString("en-NG");

// Categories where buyers don't pick size/colour
const NO_OPTION_CATEGORIES = ["food", "beauty", "home_services", "freelance", "pos", "pharmacy"];

// "color" or "clothing size and color" — from the product's own option groups
const optionNames = (p) => {
  const names = (Array.isArray(p?.variants) ? p.variants : [])
    .filter((v) => v.options?.length > 1)
    .map((v) => v.name.toLowerCase());
  if (names.length === 0) return "options";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

const SERVICE_CATEGORIES = [
  "beauty",
  "home_services",
  "printing",
  "freelance",
  "pos",
];

// Inner component — has access to CartContext
function StoreContent({
  store,
  products,
  featured,
  trending,
  newArrivals,
  categories,
  defaultProduct,
}) {
  const { addItem } = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const showCart = !SERVICE_CATEGORIES.includes(store.category);
  const [recentlyViewed, setRecentlyViewed] = useState(() =>
    getRecentlyViewed(store.storeName),
  );
  const [trackingOpen, setTrackingOpen] = useState(false);

  const [subEmail, setSubEmail] = useState("");
  const [subName, setSubName] = useState("");
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const [storeModal, setStoreModal] = useState(null);

  const [wishlistOpen, setWishlistOpen] = useState(false);
  const { toggleItem, isWishlisted } = useWishlist();

  const handleSubscribe = async () => {
    const email = subEmail.trim().toLowerCase();
    if (!email) return;
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error("Enter a valid email address");
    setSubscribing(true);
    try {
      await subscriberAPI.subscribe(store.storeName, {
        email,
        name: subName.trim(),
      });
      setSubscribed(true);
      setSubEmail("");
      setSubName("");
    } catch (err) {
      const msg = err.response?.data?.message || "";
      // Already on the list counts as success for the buyer
      if (/already/i.test(msg)) {
        setSubscribed(true);
        setSubEmail("");
        setSubName("");
      } else {
        toast.error(msg || "Couldn't subscribe. Please try again.");
      }
    } finally {
      setSubscribing(false);
    }
  };

  const handleScrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const handleToggleWishlist = (product) => {
    toggleItem({
      _id: product._id,
      name: product.name,
      price: product.price,
      images: product.images,
      category: product.category,
      inStock: product.inStock,
      whatsappOrderable: product.whatsappOrderable,
      variants: product.variants,
    });
  };

  const getWaPhone = () => {
    const phone = store.phone?.replace(/\D/g, "") || "";
    if (phone.startsWith("0")) return "234" + phone.slice(1); // 0803... → 234803...
    if (/^[789]\d{9}$/.test(phone)) return "234" + phone; // 803... (missing 0)
    return phone; // already 234...
  };

  // Product link: shop.example.com/product/123 on a custom domain,
  // gettrackeet.com/store/name/product/123 on Trackeet
  const productLink = (product) => {
    const host = window.location.hostname;
    const onTrackeet =
      /(^|\.)gettrackeet\.com$/.test(host) || host === "localhost" || host.endsWith(".vercel.app");
    return onTrackeet
      ? `${window.location.origin}/store/${store.storeName}/product/${product._id}`
      : `${window.location.origin}/product/${product._id}`;
  };

  // Store closed by the owner → no ordering, just a friendly note
  const closedToast = () =>
    toast(
      store.closed?.reopenAt
        ? `We're closed right now — back on ${new Date(store.closed.reopenAt).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" })}`
        : "We're closed right now — back soon!",
      { icon: store.closed?.emoji || "🏪" },
    );

  const handleWhatsAppOrder = (item, quantity = 1, booking = {}) => {
    if (store.closed) return closedToast();
    // Wishlist/recently viewed keep a short copy — use the full product (with sizes)
    const product = products.find((x) => x._id === item._id) || item;
    const waPhone = getWaPhone();
    if (!waPhone) return;

    // Has sizes/colours but none chosen → open the product first
    const needsOptions =
      !NO_OPTION_CATEGORIES.includes(store.category) &&
      Array.isArray(product.variants) &&
      product.variants.some((v) => v.options?.length > 1) &&
      !(booking.variants && Object.values(booking.variants).some(Boolean));
    if (needsOptions) {
      toast(`Choose your ${optionNames(product)} first`, { icon: "📏" });
      setRvProduct(products.find((x) => x._id === product._id) || product);
      return;
    }

    trackPixel("Contact", { content_name: product.name, value: product.price * quantity });

    if (product._id) {
      productAPI.trackOrder?.(product._id).catch(() => {});
      productAPI.trackView?.(product._id).catch(() => {});
    }

    const isPOS = store?.category === "pos";
    // "Gender: Women · Material: PU leather"
    const detailsText = (() => {
      const parts = Object.entries(product.attributes || {})
        .filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false)
        .map(([k, v]) => {
          const label = k
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (c) => c.toUpperCase());
          return `${label}: ${v === true ? "Yes" : v}`;
        });
      return parts.length ? `📋 ${parts.join(" · ")}\n` : "";
    })();
    // WhatsApp turns this into a preview card with the photo
    const linkText = `\n🔗 ${productLink(product)}\n`;

    const msg = isPOS
      ? encodeURIComponent(
          `Hello! 👋 I'd like to use your *${product.name}* service.\n\n` +
            `💳 *Service:* ${product.name}\n` +
            `💰 *Charge:* ${fmtN(product.price)}\n` +
            (product.attributes?.transactionType
              ? `📋 *Type:* ${product.attributes.transactionType}\n`
              : "") +
            `\nPlease confirm you are available. Thank you!`,
        )
      : encodeURIComponent(
          `Hello! 👋 I'd like to order:\n\n` +
            `🛍️ *${product.name}*\n` +
            (booking.variants &&
            Object.keys(booking.variants).filter((k) => booking.variants[k])
              .length > 0
              ? Object.entries(booking.variants)
                  .filter(([_, v]) => v)
                  .map(([k, v]) => `   • ${k}: *${v}*`)
                  .join("\n") + "\n"
              : "") +
            `💰 *Price:* ${fmtN(product.price)}` +
            (quantity > 1
              ? ` x ${quantity} = *${fmtN(product.price * quantity)}*`
              : "") +
            `\n` +
            (booking.date ? `📅 *Date:* ${booking.date}\n` : "") +
            (booking.time ? `⏰ *Time:* ${booking.time}\n` : "") +
            detailsText +
            linkText +
            `\nPlease confirm availability. Thank you!`,
        );

    window.open(`https://wa.me/${waPhone}?text=${msg}`, "_blank");
  };

  const handleAddToCart = (product, quantity = 1, variants = {}) => {
    addItem(product, quantity, variants);
    trackPixel("AddToCart", {
      content_ids: [product._id],
      content_name: product.name,
      content_type: "product",
      value: product.price * quantity,
    });
  };

  const handleProductView = (product) => {
    if (product?._id) {
      productAPI.trackView?.(product._id).catch(() => {});
      trackPixel("ViewContent", {
        content_ids: [product._id],
        content_name: product.name,
        content_type: "product",
        value: product.price,
      });
      addRecentlyViewed(store.storeName, {
        _id: product._id,
        name: product.name,
        price: product.price,
        images: product.images,
        category: product.category,
        inStock: product.inStock,
        whatsappOrderable: product.whatsappOrderable,
      });
      setRecentlyViewed(getRecentlyViewed(store.storeName));
    }
  };

  const handleProductShare = async (product) => {
    const productUrl = productLink(product);
    // WhatsApp turns the link into a preview card (photo, name, price)
    const text = `Check out *${product.name}* at ${store.name} 🛍️\n${productUrl}`;

    if (navigator.share) {
      navigator.share({ title: product.name, text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      toast.success("Product link copied!");
    }
  };

  const handleWhatsAppContact = () => {
    const waPhone = getWaPhone();
    if (!waPhone) return;
    trackPixel("Contact");
    const msg = encodeURIComponent(
      `Hello! 👋 I found your store on Trackeet and I'd like to know more.`,
    );
    window.open(`https://wa.me/${waPhone}?text=${msg}`, "_blank");
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({ title: store.name, url: window.location.href });
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Store link copied!");
    }
  };

  const handleCartOrder = (cartItems, coupon) => {
    if (store.closed) return closedToast();
    const waPhone = getWaPhone();
    if (!waPhone) return;

    const itemsList = cartItems
      .map((item) => {
        const imageText = `\n   🔗 ${productLink(item)}`;
        const variantText = item.variants
          ? Object.entries(item.variants)
              .filter(([, v]) => v)
              .map(([k, v]) => `\n   • ${k}: *${v}*`)
              .join("")
          : "";
        return `🛍️ *${item.name}* x${item.quantity} — ${fmtN(item.price * item.quantity)}${variantText}${imageText}`;
      })
      .join("\n\n");

    const subtotal = cartItems.reduce((s, i) => s + i.price * i.quantity, 0);
    const discount = coupon ? Math.min(coupon.discountAmount || 0, subtotal) : 0;
    const total = subtotal - discount;

    const msg = encodeURIComponent(
      `Hello! 👋 I'd like to order the following items:\n\n` +
        `${itemsList}\n\n` +
        (discount > 0
          ? `🧾 Subtotal: ${fmtN(subtotal)}\n🎟️ Coupon *${coupon.code}*: -${fmtN(discount)}\n`
          : "") +
        `💰 *Total: ${fmtN(total)}*\n\n` +
        `Please confirm availability. Thank you!`,
    );
    window.open(`https://wa.me/${waPhone}?text=${msg}`, "_blank");
  };

  const StoreComponent = STORE_THEMES[store.category] || GeneralStore;

  const [rvProduct, setRvProduct] = useState(null);

  // Card "+" on a product with options → open it so the buyer can choose
  useEffect(() => {
    const open = (e) => {
      const p = e.detail;
      setTimeout(() => {
        toast.dismiss(); // hide the theme's "Added to cart" toast
        toast(`Choose your ${optionNames(p)} first`, { icon: "📏" });
        setRvProduct(products.find((x) => x._id === p._id) || p);
      }, 0);
    };
    window.addEventListener("trackeet:choose-options", open);
    return () => window.removeEventListener("trackeet:choose-options", open);
  }, [products]);

  // Add to cart while closed → swap the theme's "Added" toast for the closed note
  useEffect(() => {
    const onClosed = () =>
      setTimeout(() => {
        toast.dismiss();
        closedToast();
      }, 0);
    window.addEventListener("trackeet:store-closed", onClosed);
    return () => window.removeEventListener("trackeet:store-closed", onClosed);
  }, [store.closed]);

  // "View cart" from the product modal
  useEffect(() => {
    const openCart = () => setCartOpen(true);
    window.addEventListener("trackeet:open-cart", openCart);
    return () => window.removeEventListener("trackeet:open-cart", openCart);
  }, []);

  return (
    <div className="bg-white" style={{ colorScheme: "light" }}>
      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <div className="fixed bottom-24 left-4 z-20">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-3 w-64">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold text-gray-500">
                👀 Recently Viewed
              </p>
              <button
                onClick={() => setRecentlyViewed([])}
                className="w-5 h-5 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
              >
                <X size={10} className="text-gray-500" />
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {recentlyViewed.map((p) => (
                <div
                  key={p._id}
                   onClick={() =>
                    setRvProduct(products.find((x) => x._id === p._id) || p)
                  } 
                  className="flex-shrink-0 w-16 cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-100">
                    {p.images?.[0] ? (
                      <img
                        src={optimizeImg(p.images[0], 500)}
                        loading="lazy"
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xl">
                        🛍️
                      </div>
                    )}
                  </div>
                  <p className="text-[9px] font-bold text-gray-700 truncate mt-1">
                    {p.name}
                  </p>
                  <p className="text-[9px] font-black text-purple-600">
                    {fmtN(p.price)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <StoreProductModal
        product={rvProduct && (products.find((x) => x._id === rvProduct._id) || rvProduct)}
        onClose={() => setRvProduct(null)}
        onOrder={handleWhatsAppOrder}
        onContact={handleWhatsAppContact}
        actionLabel="Order via WhatsApp"
        storeClosed={!!store.closed}
        category={store.category}
        onShare={handleProductShare}
        onAddToCart={handleAddToCart}
        storeName={store.storeName}
        allProducts={products}
        onSelectProduct={(p) => {
          setRvProduct(p);
        }}
      />
      <div className="pb-20">
        <StoreClosedBanner closed={store.closed} onContact={handleWhatsAppContact} />
        <StoreBanner storeName={store.storeName} />

        <StoreComponent
          store={store}
          products={products}
          featured={featured}
          trending={trending}
          newArrivals={newArrivals}
          categories={categories}
          handleWhatsAppOrder={handleWhatsAppOrder}
          handleWhatsAppContact={handleWhatsAppContact}
          handleProductView={handleProductView}
          handleShare={handleShare}
          handleProductShare={handleProductShare}
          handleAddToCart={handleAddToCart}
          storeName={store.storeName}
          defaultProduct={defaultProduct}
          onToggleWishlist={handleToggleWishlist}
          isWishlisted={isWishlisted}
        />
      </div>

      <StoreFaq storeName={store.storeName} />

      {/* Newsletter */}
      <div className="px-4 mb-4">
        <div className="bg-purple-50 rounded-2xl p-4 text-center space-y-3">
          <p className="font-black text-gray-800 text-sm">
            📬 Get Updates from {store.name}
          </p>
          <p className="text-xs text-gray-500">
            Subscribe for new products, sales and offers
          </p>
          {subscribed ? (
            <div className="py-2">
              <p className="text-sm font-bold text-purple-600">
                🎉 You're subscribed!
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                We'll keep you posted on the latest updates.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="Your name (optional)"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-purple-400 bg-white"
              />
              <div className="flex gap-2 w-full">
                <input
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSubscribe()}
                  placeholder="Your email address"
                  type="email"
                  className="min-w-0 flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-purple-400 bg-white"
                />
                <button
                  onClick={handleSubscribe}
                  disabled={subscribing || !subEmail.trim()}
                  className="shrink-0 bg-purple-600 text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-purple-700 transition-colors disabled:opacity-50"
                >
                  {subscribing ? "..." : "Join"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Store footer */}
      <div className="px-4 pb-8 mt-4 mb-20 lg:mb-8">
        <div className="text-center py-4 bg-gray-50 rounded-2xl space-y-3">
          <div className="flex items-center justify-center gap-4 flex-wrap">
            {store.aboutUs && (
              <button
                onClick={() => setStoreModal("about")}
                className="text-xs text-gray-500 hover:text-purple-500 transition-colors font-medium"
              >
                About Us
              </button>
            )}
            {(store.contactEmail || store.contactPhones?.length > 0) && (
              <button
                onClick={() => setStoreModal("contact")}
                className="text-xs text-gray-500 hover:text-purple-500 transition-colors font-medium"
              >
                Contact Us
              </button>
            )}
            {store.termsAndConditions && (
              <button
                onClick={() => setStoreModal("terms")}
                className="text-xs text-gray-500 hover:text-purple-500 transition-colors font-medium"
              >
                Terms & Conditions
              </button>
            )}
            {store.refundPolicy && (
              <button
                onClick={() => setStoreModal("refund")}
                className="text-xs text-gray-500 hover:text-purple-500 transition-colors font-medium"
              >
                Refund Policy
              </button>
            )}
            {/* <button
              onClick={() => setTrackingOpen(true)}
              className="text-xs text-gray-500 hover:text-purple-500 transition-colors font-medium"
            >
              📦 Track Order
            </button> */}
          </div>

          <p className="text-xs text-gray-400">
            © {new Date().getFullYear()} {store.name}. All rights reserved.
          </p>

          <a
            href="https://gettrackeet.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-purple-500 transition-colors"
          >
            Powered by{" "}
            <span className="font-bold text-purple-500">Trackeet</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </div>

      {/* Store policy modal */}
      {storeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h3 className="font-black text-gray-800 text-lg">
                {storeModal === "about"
                  ? "About Us"
                  : storeModal === "terms"
                    ? "Terms & Conditions"
                    : storeModal === "refund"
                      ? "Refund Policy"
                      : "Contact Us"}
              </h3>
              <button
                onClick={() => setStoreModal(null)}
                className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
              >
                <X size={16} className="text-gray-500" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {storeModal === "contact" ? (
                <div className="space-y-4">
                  {store.contactEmail && (
                    <div>
                      <p className="text-xs font-bold text-gray-400 uppercase mb-2">
                        Email
                      </p>
                      <a
                        href={`mailto:${store.contactEmail}`}
                        className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl hover:bg-purple-50 transition-colors"
                      >
                        <div className="w-9 h-9 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
                          <span className="text-sm">✉️</span>
                        </div>
                        <span className="text-sm font-semibold text-gray-700">
                          {store.contactEmail}
                        </span>
                      </a>
                    </div>
                  )}
                  {store.contactPhones?.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-gray-400 uppercase mb-2">
                        Phone Numbers
                      </p>
                      <div className="space-y-2">
                        {store.contactPhones.map((phone, i) => (
                          <a
                            key={i}
                            href={`tel:${phone}`}
                            className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl hover:bg-purple-50 transition-colors"
                          >
                            <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                              <span className="text-sm">📞</span>
                            </div>
                            <span className="text-sm font-semibold text-gray-700">
                              {phone}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {store.phone && (
                    <div>
                      <p className="text-xs font-bold text-gray-400 uppercase mb-2">
                        WhatsApp
                      </p>
                      <a
                        href={`https://wa.me/${getWaPhone()}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl hover:bg-green-50 transition-colors"
                      >
                        <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                          <span className="text-sm">💬</span>
                        </div>
                        <span className="text-sm font-semibold text-gray-700">
                          Chat on WhatsApp
                        </span>
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
                  {storeModal === "about"
                    ? store.aboutUs
                    : storeModal === "terms"
                      ? store.termsAndConditions
                      : storeModal === "refund"
                        ? store.refundPolicy
                        : ""}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <BottomNav
        category={store.category}
        onHome={handleScrollTop}
        onWishlist={() => setWishlistOpen(true)}
        onCart={() => setCartOpen(true)}
        onContact={handleWhatsAppContact}
        onTrack={() => setTrackingOpen(true)}
      />

      <WishlistDrawer
        open={wishlistOpen}
        onClose={() => setWishlistOpen(false)}
        onOrder={handleWhatsAppOrder}
        onProductClick={(p) => setRvProduct(products.find((x) => x._id === p._id) || p)}
        category={store.category}
        products={products}
      />

      {showCart && (
        <>
          <CartDrawer
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            onOrder={handleCartOrder}
            store={store}
            onProductClick={(p) => {
              setRvProduct(products.find((x) => x._id === p._id) || p);
            }}
          />
        </>
      )}

      <OrderTrackingModal
        open={trackingOpen}
        onClose={() => setTrackingOpen(false)}
        storeName={store.storeName}
      />
    </div>
  );
}

// Outer component — fetches data and wraps CartProvider
export default function StorefrontPage({ defaultProduct }) {
  const { storeName } = useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["storefront", storeName],
    queryFn: () => productAPI.getStorefront(storeName).then((r) => r.data),
    staleTime: 0,
    refetchInterval: 20000, // picks up open/closed and stock changes
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (data?.store?.metaPixelId) initMetaPixel(data.store.metaPixelId);
  }, [data?.store?.metaPixelId]);

  useEffect(() => {
    // Force light mode on storefront
    document.documentElement.classList.remove("dark");
    document.documentElement.setAttribute("data-theme", "light");

    return () => {
      // Restore when leaving storefront
      const savedTheme = localStorage.getItem("theme-storage");
      if (savedTheme) {
        try {
          const parsed = JSON.parse(savedTheme);
          if (parsed?.state?.isDark) {
            document.documentElement.classList.add("dark");
          }
        } catch {}
      }
    };
  }, []);

  if (isLoading)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500">Loading store...</p>
        </div>
      </div>
    );

  if (!data?.store)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center max-w-sm">
          <div className="text-6xl mb-4">🔍</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">
            Store Not Found
          </h1>
          <p className="text-gray-500">
            This store doesn't exist or is currently unavailable.
          </p>
          <a
            href="/"
            className="inline-block mt-4 px-6 py-3 bg-purple-600 text-white rounded-2xl font-semibold"
          >
            Go to Trackeet
          </a>
        </div>
      </div>
    );

  const store = data.store;
  const products = data.products || [];
  const featured = data.featured || [];
  const trending = data.trending || [];
  const newArrivals = data.newArrivals || [];
  const categories = data.categories || [];

  const seoTitle = `${store.name} — Shop on Trackeet`;
  const seoDesc = `Browse products and services from ${store.name}. Order via WhatsApp instantly.`;
  const seoImage = store.logo || "https://gettrackeet.com/og-default.png";
  const seoUrl = `https://gettrackeet.com/store/${store.storeName}`;

  return (
    <CartProvider
      storeName={store.storeName}
      requireOptions={!NO_OPTION_CATEGORIES.includes(store.category)}
      closed={!!store.closed}
    >
      <WishlistProvider storeName={store.storeName}>
        <Helmet>
          <title>{seoTitle}</title>
          <meta name="description" content={seoDesc} />
          <meta property="og:title" content={seoTitle} />
          <meta property="og:description" content={seoDesc} />
          <meta property="og:image" content={seoImage} />
          <meta property="og:url" content={seoUrl} />
          <meta property="og:type" content="website" />
          <meta property="og:site_name" content="Trackeet" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={seoTitle} />
          <meta name="twitter:description" content={seoDesc} />
          <meta name="twitter:image" content={seoImage} />
        </Helmet>
        <CheckoutProvider storeName={store.storeName} store={store}>
          <StoreContent
            store={store}
            products={products}
            featured={featured}
            trending={trending}
            newArrivals={newArrivals}
            categories={categories}
            defaultProduct={defaultProduct}
          />
        </CheckoutProvider>
      </WishlistProvider>
    </CartProvider>
  );
}
