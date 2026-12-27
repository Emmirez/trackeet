// Meta (Facebook/Instagram) Pixel for a store.
// - Loads only on that store's pages, and only after the visitor accepts cookies.
// - Events go only to that store's pixel (trackSingle), never to another store's.

let pixelId = null; // the store pixel currently in use
let loaded = false;

const hasConsent = () => {
  try {
    return localStorage.getItem("cookieConsent") === "accepted";
  } catch {
    return false;
  }
};

const loadScript = () => {
  if (window.fbq) return;
  /* eslint-disable */
  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = !0;
    n.version = "2.0";
    n.queue = [];
    t = b.createElement(e);
    t.async = !0;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
  /* eslint-enable */
  window.fbq.disablePushState = true; // we send page views ourselves
};

const start = () => {
  if (!pixelId || loaded) return;
  loadScript();
  window.fbq("set", "autoConfig", false, pixelId); // no automatic button-click events
  window.fbq("init", pixelId);
  loaded = true;
  window.fbq("trackSingle", pixelId, "PageView");
};

// Call once a store's data has loaded
export const initMetaPixel = (id) => {
  if (!id || !/^\d{8,20}$/.test(id)) return;
  if (pixelId !== id) {
    pixelId = id;
    loaded = false;
  }
  if (hasConsent()) start();
  else window.addEventListener("cookie-consent-accepted", start, { once: true });
};

// Send an event to the current store's pixel (does nothing if it isn't loaded)
export const trackPixel = (event, data = {}) => {
  if (!loaded || !pixelId || !window.fbq) return false;
  window.fbq("trackSingle", pixelId, event, { currency: "NGN", ...data });
  return true;
};