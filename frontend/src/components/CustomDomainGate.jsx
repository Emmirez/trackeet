import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { domainAPI } from "../services/api.js";

// When the site is opened on a store's own domain (e.g. trendova.com),
// show only that store with clean links:
//   trendova.com/                → the store
//   trendova.com/product/123     → a product
//   trendova.com/order/TRKO-...  → order status after paying
// Everything else (login, pricing, dashboard) lives on gettrackeet.com.

const MAIN_SITE = "https://gettrackeet.com";
const STORE_SUBPATHS = ["/product/", "/order/"];

const isMainHost = (h) =>
  h === "localhost" ||
  h === "127.0.0.1" ||
  /^\d+\.\d+\.\d+\.\d+$/.test(h) ||
  /(^|\.)gettrackeet\.com$/.test(h) ||
  h.endsWith(".vercel.app");

export const IS_CUSTOM_DOMAIN = typeof window !== "undefined" && !isMainHost(window.location.hostname);

// The store this domain belongs to (set once the lookup finishes). App.jsx uses it to map clean links.
let customStoreName = null;
export const getCustomDomainStore = () => customStoreName;

// Clean browser path → the app's internal path, e.g. "/product/1" → "/store/trendova/product/1"
export const toStorePath = (pathname) =>
  customStoreName ? `/store/${customStoreName}${pathname === "/" ? "" : pathname}` : pathname;

function FullScreen({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6 font-poppins">
      <div className="text-center">{children}</div>
    </div>
  );
}

export default function CustomDomainGate({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: IS_CUSTOM_DOMAIN, storeName: null });

  // Find the store for this domain (retry if the server is waking up)
  useEffect(() => {
    if (!IS_CUSTOM_DOMAIN) return;
    let cancelled = false;
    const load = async (attempt = 1) => {
      try {
        const { data } = await domainAPI.lookup(window.location.hostname);
        if (cancelled) return;
        customStoreName = data.storeName;
        setState({ loading: false, storeName: data.storeName });
      } catch (err) {
        if (cancelled) return;
        if (err.response?.status === 404) {
          setState({ loading: false, storeName: null });
        } else if (attempt < 12) {
          setTimeout(() => load(attempt + 1), 5000); // server may be waking up (up to ~1 minute)
        } else {
          setState({ loading: false, storeName: null, failed: true });
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const { pathname, search, hash } = location;
  const base = state.storeName ? `/store/${state.storeName}` : null;
  const isLongStoreLink = !!base && (pathname === base || pathname.startsWith(`${base}/`));
  const isOtherStoreLink = !!base && !isLongStoreLink && pathname.startsWith("/store/");
  const isCleanStorePath = pathname === "/" || STORE_SUBPATHS.some((p) => pathname.startsWith(p));

  // Tidy the address bar and keep visitors inside this store
  useEffect(() => {
    if (!IS_CUSTOM_DOMAIN || state.loading || !base) return;
    if (isLongStoreLink) {
      // /store/trendova/product/1 → /product/1
      navigate((pathname.slice(base.length) || "/") + search + hash, { replace: true });
    } else if (isOtherStoreLink) {
      navigate("/", { replace: true });
    } else if (!isCleanStorePath) {
      window.location.replace(MAIN_SITE + pathname + search);
    }
  }, [state.loading, base, isLongStoreLink, isOtherStoreLink, isCleanStorePath, pathname, search, hash, navigate]);

  if (!IS_CUSTOM_DOMAIN) return children;

  if (state.loading || (base && !isCleanStorePath)) {
    return (
      <FullScreen>
        <div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500">Loading store...</p>
      </FullScreen>
    );
  }

  if (state.failed) {
    return (
      <FullScreen>
        <p className="text-5xl mb-3">⏳</p>
        <h1 className="text-lg font-black text-gray-800">Couldn't load the store</h1>
        <p className="text-sm text-gray-500 mt-1 mb-5">Please check your connection and try again.</p>
        <button
          onClick={() => window.location.reload()}
          className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-2xl font-bold text-sm"
        >
          Try again
        </button>
      </FullScreen>
    );
  }

  if (!state.storeName) {
    return (
      <FullScreen>
        <p className="text-5xl mb-3">🛍️</p>
        <h1 className="text-lg font-black text-gray-800">Store not found</h1>
        <p className="text-sm text-gray-500 mt-1 mb-5">This domain isn't connected to a store right now.</p>
        <a
          href={MAIN_SITE}
          className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-2xl font-bold text-sm"
        >
          Go to Trackeet
        </a>
      </FullScreen>
    );
  }

  return children;
}