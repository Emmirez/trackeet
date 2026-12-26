import CustomDomain from "../models/CustomDomain.js";
import User from "../models/User.js";
import { asyncHandler, AppError } from "../utils/appError.js";
import {
  vercelConfigured,
  vercelError,
  addProjectDomain,
  getProjectDomain,
  verifyProjectDomain,
  getDomainConfig,
  removeProjectDomain,
} from "../services/vercelDomainService.js";

export const DOMAIN_PLANS = ["business", "enterprise"];
const GRACE_DAYS = 7;
const DEFAULT_A = "76.76.21.21";
const DEFAULT_CNAME = "cname.vercel-dns.com";

const isEligible = (plan) => DOMAIN_PLANS.includes(plan);

// Endings with two parts, e.g. trendova.com.ng → apex
const TWO_PART_TLDS = [
  "com.ng", "org.ng", "net.ng", "edu.ng", "gov.ng", "name.ng", "sch.ng", "mil.ng",
  "co.uk", "org.uk", "co.za", "co.ke", "com.gh", "co.ug", "com.au",
];

export const normalizeHost = (input = "") =>
  String(input)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .split("?")[0]
    .split(":")[0]
    .replace(/\.$/, "");

const apexLength = (domain) => {
  const parts = domain.split(".");
  return parts.length >= 3 && TWO_PART_TLDS.includes(parts.slice(-2).join(".")) ? 3 : 2;
};
const isApexDomain = (domain) => domain.split(".").length === apexLength(domain);
// "shop.trendova.com" → "shop" (the Host/Name field at the registrar)
const subHost = (domain) => domain.split(".").slice(0, -apexLength(domain)).join(".");

// ── Small cache (lookups + CORS checks happen on every store visit) ──
const cache = new Map(); // host → { at, storeName|null }
const CACHE_MS = 60 * 1000;
const clearCache = () => cache.clear();

const removeEverywhere = async (doc) => {
  try {
    if (doc.wwwDomain) await removeProjectDomain(doc.wwwDomain);
    await removeProjectDomain(doc.domain);
  } catch (e) {
    console.error("Vercel remove failed:", vercelError(e));
  }
  await CustomDomain.deleteOne({ _id: doc._id });
  clearCache();
};

// Resolve a host to a store, applying the 7-day downgrade grace period
const resolveHost = async (rawHost) => {
  const host = normalizeHost(rawHost);
  if (!host) return null;
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.storeName;

  const bare = host.startsWith("www.") ? host.slice(4) : host;
  const doc = await CustomDomain.findOne({ $or: [{ domain: host }, { domain: bare }, { wwwDomain: host }] });
  let storeName = null;

  if (doc) {
    const owner = await User.findById(doc.user).select("storeName storeActive plan");
    if (owner?.storeName && owner.storeActive !== false) {
      if (isEligible(owner.plan)) {
        if (doc.graceUntil) {
          doc.graceUntil = null;
          await doc.save();
        }
        storeName = owner.storeName;
      } else if (!doc.graceUntil) {
        doc.graceUntil = new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000);
        await doc.save();
        storeName = owner.storeName;
      } else if (doc.graceUntil > new Date()) {
        storeName = owner.storeName;
      } else {
        await removeEverywhere(doc);
      }
    }
  }

  cache.set(host, { at: Date.now(), storeName });
  return storeName;
};

// Used by CORS in server.js: allow requests from connected store domains
export const isCustomDomainOrigin = async (origin) => {
  try {
    const host = new URL(origin).hostname;
    return !!(await resolveHost(host));
  } catch {
    return false;
  }
};

// DNS records the vendor must add
const dnsInstructions = (doc, config) => {
  const records = [];
  if (doc.isApex) {
    const ip = config?.recommendedIPv4?.[0]?.value?.[0] || DEFAULT_A;
    records.push({ type: "A", host: "@", value: ip });
    records.push({ type: "CNAME", host: "www", value: DEFAULT_CNAME });
  } else {
    const cname = config?.recommendedCNAME?.[0]?.value || DEFAULT_CNAME;
    records.push({ type: "CNAME", host: subHost(doc.domain), value: String(cname).replace(/\.$/, "") });
  }
  for (const v of doc.verification || []) {
    if (v.type && v.domain && v.value) {
      records.push({ type: v.type, host: v.domain.replace(`.${doc.domain}`, "").replace(doc.domain, "@"), value: v.value });
    }
  }
  return records;
};

const refreshStatus = async (doc) => {
  let config = null;
  try {
    const pd = await verifyProjectDomain(doc.domain);
    config = await getDomainConfig(doc.domain);
    const verified = pd?.verified !== false;
    doc.verification = verified ? [] : (pd?.verification || []).map((v) => ({ type: v.type, domain: v.domain, value: v.value }));
    doc.status = verified && config && !config.misconfigured ? "active" : "pending";
  } catch (e) {
    console.error("Vercel check failed:", vercelError(e));
  }
  doc.lastCheckedAt = new Date();
  await doc.save();
  clearCache();
  return config;
};

const payload = async (user, doc, config) => {
  if (doc && config === undefined) {
    try {
      config = await getDomainConfig(doc.domain);
    } catch {
      config = null;
    }
  }
  return {
    success: true,
    eligible: isEligible(user.plan),
    plan: user.plan || "free",
    domain: doc
      ? {
          domain: doc.domain,
          wwwDomain: doc.wwwDomain,
          isApex: doc.isApex,
          status: doc.status,
          graceUntil: doc.graceUntil,
          lastCheckedAt: doc.lastCheckedAt,
          records: dnsInstructions(doc, config),
        }
      : null,
  };
};

// ── OWNER ──
export const getMyDomain = asyncHandler(async (req, res) => {
  const doc = await CustomDomain.findOne({ user: req.user._id });
  res.json(await payload(req.user, doc));
});

export const connectDomain = asyncHandler(async (req, res) => {
  if (!isEligible(req.user.plan)) {
    throw new AppError("Custom domains are available on the Business and Enterprise plans", 403);
  }
  if (!vercelConfigured()) throw new AppError("Custom domains aren't available right now. Try again later.", 503);
  if (!req.user.storeName) throw new AppError("Set up your store first", 400);

  const existing = await CustomDomain.findOne({ user: req.user._id });
  if (existing) throw new AppError("Remove your current domain before adding a new one", 400);

  let domain = normalizeHost(req.body.domain);
  if (domain.startsWith("www.")) domain = domain.slice(4);

  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) {
    throw new AppError("Enter a valid domain, like trendova.com or shop.trendova.com", 400);
  }
  if (/(^|\.)(gettrackeet\.com|vercel\.app|onrender\.com)$/.test(domain)) {
    throw new AppError("You can't use this domain", 400);
  }
  const taken = await CustomDomain.findOne({ $or: [{ domain }, { wwwDomain: domain }] });
  if (taken) throw new AppError("This domain is already connected to another store", 400);

  const isApex = isApexDomain(domain);
  const wwwDomain = isApex ? `www.${domain}` : "";

  try {
    await addProjectDomain(domain);
    if (wwwDomain) await addProjectDomain(wwwDomain, domain);
  } catch (e) {
    if (e.inUse) throw new AppError(e.message, 400);
    console.error("Vercel add failed:", vercelError(e));
    throw new AppError(`Couldn't add domain: ${vercelError(e)}`, 400);
  }

  const doc = await CustomDomain.create({ user: req.user._id, domain, isApex, wwwDomain });
  const config = await refreshStatus(doc);
  res.status(201).json(await payload(req.user, doc, config));
});

export const checkDomain = asyncHandler(async (req, res) => {
  const doc = await CustomDomain.findOne({ user: req.user._id });
  if (!doc) throw new AppError("No domain connected", 404);
  const config = await refreshStatus(doc);
  res.json(await payload(req.user, doc, config));
});

export const removeDomain = asyncHandler(async (req, res) => {
  const doc = await CustomDomain.findOne({ user: req.user._id });
  if (!doc) throw new AppError("No domain connected", 404);
  await removeEverywhere(doc);
  res.json(await payload(req.user, null, null));
});

// ── PUBLIC: which store owns this host? ──
export const lookupDomain = asyncHandler(async (req, res) => {
  const storeName = await resolveHost(req.query.host);
  if (!storeName) throw new AppError("Store not found", 404);
  res.json({ success: true, storeName });
});

// Store's live domain (used for Paystack return links)
export const activeDomainFor = async (userId) => {
  const doc = await CustomDomain.findOne({ user: userId, status: "active" }).select("domain");
  return doc?.domain || null;
};