import express from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import User from "../models/User.js";

// Preview cards for WhatsApp / Facebook / X when a product link is shared
const r = express.Router();

const esc = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const fmtN = (n) => "₦" + Math.round(n || 0).toLocaleString("en-NG");

// Square, compressed JPG so WhatsApp shows the big picture card
const ogImage = (u = "") =>
  u.includes("/upload/")
    ? u.replace("/upload/", "/upload/w_1000,h_1000,c_fill,q_70,f_jpg/")
    : u;

r.get("/product/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).end();

    const p = await Product.findById(req.params.id)
      .select("name description price comparePrice images user owner isActive")
      .lean();
    if (!p || p.isActive === false) return res.status(404).end();

    const owner = await User.findById(p.user || p.owner)
      .select("businessName storeName")
      .lean();
    const storeTitle = owner?.businessName || owner?.storeName || "Trackeet";

    const price =
      fmtN(p.price) +
      (p.comparePrice > p.price ? ` (was ${fmtN(p.comparePrice)})` : "");
    const desc = (p.description || "").replace(/\s+/g, " ").trim();
    const short = desc.length > 150 ? desc.slice(0, 147) + "…" : desc;
    const description = short ? `${price} · ${short}` : price;
    const image = ogImage(p.images?.[0] || "");
    const url = String(req.query.url || "");

    res
      .set("Cache-Control", "public, max-age=600")
      .type("html")
      .send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(p.name)} — ${esc(storeTitle)}</title>
<meta name="description" content="${esc(description)}" />
<meta property="og:type" content="product" />
<meta property="og:site_name" content="${esc(storeTitle)}" />
<meta property="og:title" content="${esc(p.name)}" />
<meta property="og:description" content="${esc(description)}" />
${image ? `<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:width" content="1000" />
<meta property="og:image:height" content="1000" />` : ""}
${url ? `<meta property="og:url" content="${esc(url)}" />` : ""}
<meta property="product:price:amount" content="${Math.round(p.price || 0)}" />
<meta property="product:price:currency" content="NGN" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(p.name)}" />
<meta name="twitter:description" content="${esc(description)}" />
${image ? `<meta name="twitter:image" content="${esc(image)}" />` : ""}
</head>
<body><h1>${esc(p.name)}</h1><p>${esc(description)}</p></body>
</html>`);
  } catch (e) {
    res.status(500).end();
  }
});

export default r;