import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { domainAPI } from "../services/api.js";

// When the site is opened on a store's own domain (e.g. trendova.com),
// show only that store. Everything else (login, pricing, dashboard) lives on gettrackeet.com.

const MAIN_SITE = "https://gettrackeet.com";

const isMainHost = (h) =>
  h === "localhost" ||
  h === "127.0.0.1" ||
  /^\d+\.\d+\.\d+\.\d+$/.test(h) ||
  /(^|\.)gettrackeet\.com$/.test(h) ||
  h.endsWith(".vercel.app");

export const IS_CUSTOM_DOMAIN = typeof window !== "undefined" && !isMainHost(window.location.hostname);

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
        if (!cancelled) setState({ loading: false, storeName: data.storeName });
      } catch (err) {
        if (cancelled) return;
        if (err.response?.status !== 404 && attempt < 4) {
          setTimeout(() => load(attempt + 1), 3000);
        } else {
          setState({ loading: false, storeName: null });
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const base = state.storeName ? `/store/${state.storeName}` : null;
  const onStorePath = !!base && (location.pathname === base || location.pathname.startsWith(`${base}/`));

  // Keep visitors inside this store
  useEffect(() => {
    if (!IS_CUSTOM_DOMAIN || state.loading || !base || onStorePath) return;
    if (location.pathname === "/" || location.pathname.startsWith("/store/")) {
      navigate(base + location.search, { replace: true });
    } else {
      window.location.replace(MAIN_SITE + location.pathname + location.search);
    }
  }, [state.loading, base, onStorePath, location.pathname, location.search, navigate]);

  if (!IS_CUSTOM_DOMAIN) return children;

  if (state.loading || (base && !onStorePath)) {
    return (
      <FullScreen>
        <div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500">Loading store...</p>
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