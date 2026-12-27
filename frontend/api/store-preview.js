// Link previews for store and product links.
// WhatsApp, Facebook, Telegram etc. don't run JavaScript, so vercel.json sends
// those bots here. We return a tiny HTML page with the store's / product's
// name, description and photo in Open Graph tags. Normal visitors never see this.

const API = process.env.PREVIEW_API_URL || "https://trackeet-d2cr.onrender.com/api";
const SITE = process.env.PREVIEW_SITE_URL || "https://gettrackeet.com";
const DEFAULT_IMAGE = `${SITE}/Trackeet-logo.png`;

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const naira = (n) => "₦" + Number(n || 0).toLocaleString("en-NG");

const short = (s = "", max = 155) => {
  const clean = String(s).replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + "…" : clean;
};

// 1200x630 JPG from Cloudinary (the size WhatsApp/Facebook previews look best at)
// Logos are padded (not cropped) on a white background.
const previewImage = (url, isLogo = false) => {
  if (typeof url !== "string" || !url) return DEFAULT_IMAGE;
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  const t = isLogo ? "f_jpg,q_auto,c_pad,b_white,w_1200,h_630" : "f_jpg,q_auto,c_fill,g_auto,w_1200,h_630";
  return url.replace("/upload/", `/upload/${t}/`);
};

export default async function handler(req, res) {
  let store = String(req.query.store || "");
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(":")[0].toLowerCase();
  const onCustomDomain = !!host && !/(^|\.)gettrackeet\.com$/.test(host) && !host.endsWith(".vercel.app");
  if (!store && onCustomDomain) {
    try {
      const r = await fetch(`${API}/domains/lookup?host=${encodeURIComponent(host)}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) store = (await r.json()).storeName || "";
    } catch {
      // fall back to the generic preview
    }
  }
  const base = onCustomDomain ? `https://${host}` : SITE;
  const product = req.query.product ? String(req.query.product) : "";
  const pageUrl = onCustomDomain
    ? product
      ? `${base}/product/${product}`
      : `${base}/`
    : product
      ? `${base}/store/${store}/product/${product}`
      : `${base}/store/${store}`;

  let title = "Trackeet — Sell smarter on WhatsApp";
  let description = "Online store, WhatsApp orders, invoices and payments for small businesses.";
  let image = DEFAULT_IMAGE;

  try {
    // One request to the public storefront endpoint (doesn't count as a product view)
    const r = await fetch(`${API}/products/store/${encodeURIComponent(store)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const data = await r.json();
      const s = data.store || {};
      const storeTitle = s.name || "Online store";
      const items = data.products || [];
      const p = product ? items.find((x) => String(x._id) === product) : null;

      if (p) {
        title = `${p.name} — ${naira(p.price)} | ${storeTitle}`;
        description = short(p.description) || `Order ${p.name} from ${storeTitle} on WhatsApp.`;
        image = p.images?.[0] ? previewImage(p.images[0]) : previewImage(s.logo, true);
      } else {
        title = `${storeTitle} — Shop online`;
        description =
          short(s.aboutUs) ||
          `Browse ${items.length} product${items.length === 1 ? "" : "s"} from ${storeTitle} and order on WhatsApp.`;
        image = s.bannerImage
          ? previewImage(s.bannerImage)
          : s.logo
            ? previewImage(s.logo, true)
            : previewImage(items[0]?.images?.[0]);
      }
    }
  } catch {
    // Backend slow/asleep — fall back to the generic Trackeet preview
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<meta property="og:type" content="${product ? "product" : "website"}" />
<meta property="og:site_name" content="Trackeet" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:url" content="${esc(pageUrl)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${esc(image)}" />
<link rel="canonical" href="${esc(pageUrl)}" />
</head>
<body>
<p><a href="${esc(pageUrl)}">${esc(title)}</a></p>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // Cache on Vercel's edge for 10 minutes, serve stale for a day while refreshing
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.status(200).send(html);
}
