import HelpArticle from "../models/HelpArticle.js";
import PlatformSettings from "../models/PlatformSettings.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import { HELP_SEED } from "../utils/helpSeed.js";

export const HELP_CATEGORIES = [
  { key: "getting-started", label: "Getting started" },
  { key: "store", label: "Store & products" },
  { key: "orders", label: "Orders & payments" },
  { key: "invoices", label: "Invoices" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "domain", label: "Domain" },
  { key: "billing", label: "Plans & marketing" },
];
const CATEGORY_KEYS = HELP_CATEGORIES.map((c) => c.key);

// Add the starter guides the first time (only when there are none)
let seeded = false;
const ensureSeeded = async () => {
  if (seeded) return;
  if ((await HelpArticle.estimatedDocumentCount()) === 0) {
    await HelpArticle.insertMany(HELP_SEED, { ordered: false }).catch(() => {});
  }
  seeded = true;
};

const slugify = (s = "") =>
  String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const LIST_FIELDS = "title slug category summary pages link order";

// ── PUBLIC ──
export const listArticles = asyncHandler(async (req, res) => {
  await ensureSeeded();
  const { q, category, page } = req.query;
  const filter = { published: true };
  if (category && CATEGORY_KEYS.includes(category)) filter.category = category;
  if (page) filter.pages = String(page);
  if (q && String(q).trim()) {
    const words = String(q).trim().slice(0, 60).split(/\s+/).map(escapeRegex);
    filter.$and = words.map((w) => ({
      $or: [
        { title: { $regex: w, $options: "i" } },
        { summary: { $regex: w, $options: "i" } },
        { keywords: { $regex: w, $options: "i" } },
        { body: { $regex: w, $options: "i" } },
      ],
    }));
  }
  const articles = await HelpArticle.find(filter).select(LIST_FIELDS).sort({ order: 1, createdAt: 1 }).limit(100);
  res.json({ success: true, articles, categories: HELP_CATEGORIES });
});

export const getArticle = asyncHandler(async (req, res) => {
  const article = await HelpArticle.findOne({ slug: req.params.slug, published: true }).select(
    "title slug category summary body link pages",
  );
  if (!article) throw new AppError("Guide not found", 404);
  res.json({ success: true, article });
});

export const articleFeedback = asyncHandler(async (req, res) => {
  const field = req.body.helpful ? "helpful" : "notHelpful";
  const r = await HelpArticle.updateOne({ slug: req.params.slug, published: true }, { $inc: { [field]: 1 } });
  if (!r.matchedCount) throw new AppError("Guide not found", 404);
  res.json({ success: true });
});

export const getSupportContact = asyncHandler(async (req, res) => {
  const s = await PlatformSettings.findOne().select("supportWhatsApp supportEmail");
  res.json({
    success: true,
    whatsapp: s?.supportWhatsApp || "",
    email: s?.supportEmail || "",
  });
});

// ── ADMIN ──
const cleanBody = (b) => {
  const out = {};
  if (b.title !== undefined) out.title = String(b.title).trim();
  if (b.slug !== undefined) out.slug = slugify(b.slug);
  if (b.category !== undefined) {
    if (!CATEGORY_KEYS.includes(b.category)) throw new AppError("Invalid category", 400);
    out.category = b.category;
  }
  if (b.summary !== undefined) out.summary = String(b.summary).trim();
  if (b.body !== undefined) out.body = String(b.body);
  if (b.link !== undefined) out.link = String(b.link).trim();
  if (b.keywords !== undefined) out.keywords = String(b.keywords).trim();
  if (b.order !== undefined) out.order = Number(b.order) || 0;
  if (b.published !== undefined) out.published = !!b.published;
  if (b.pages !== undefined) {
    const arr = Array.isArray(b.pages) ? b.pages : String(b.pages).split(",");
    out.pages = arr.map((p) => String(p).trim().toLowerCase()).filter(Boolean);
  }
  return out;
};

export const adminListArticles = asyncHandler(async (req, res) => {
  await ensureSeeded();
  const articles = await HelpArticle.find().sort({ category: 1, order: 1, createdAt: 1 });
  res.json({ success: true, articles, categories: HELP_CATEGORIES });
});

export const adminCreateArticle = asyncHandler(async (req, res) => {
  const data = cleanBody(req.body);
  if (!data.title) throw new AppError("Title is required", 400);
  data.slug = data.slug || slugify(data.title);
  if (await HelpArticle.exists({ slug: data.slug })) throw new AppError("A guide with this link name already exists", 400);
  const article = await HelpArticle.create(data);
  res.status(201).json({ success: true, article });
});

export const adminUpdateArticle = asyncHandler(async (req, res) => {
  const data = cleanBody(req.body);
  if (data.title === "") throw new AppError("Title is required", 400);
  if (data.slug && (await HelpArticle.exists({ slug: data.slug, _id: { $ne: req.params.id } }))) {
    throw new AppError("A guide with this link name already exists", 400);
  }
  const article = await HelpArticle.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
  if (!article) throw new AppError("Guide not found", 404);
  res.json({ success: true, article });
});

export const adminDeleteArticle = asyncHandler(async (req, res) => {
  const r = await HelpArticle.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) throw new AppError("Guide not found", 404);
  res.json({ success: true });
});

export const adminUpdateSupportContact = asyncHandler(async (req, res) => {
  const raw = String(req.body.whatsapp || "").replace(/\D/g, "");
  let whatsapp = raw;
  if (raw.startsWith("0")) whatsapp = "234" + raw.slice(1);
  if (whatsapp && !/^\d{10,15}$/.test(whatsapp)) throw new AppError("Enter a valid WhatsApp number", 400);
  let s = await PlatformSettings.findOne();
  if (!s) s = await PlatformSettings.create({});
  s.supportWhatsApp = whatsapp;
  await s.save();
  res.json({ success: true, whatsapp: s.supportWhatsApp, email: s.supportEmail || "" });
});