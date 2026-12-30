import Product from "../models/Product.js";
import User from "../models/User.js";
import WhatsAppSettings from "../models/WhatsAppSettings.js";
import { createNotification } from "../utils/createNotification.js";
import { stockChoices } from "../utils/variantStock.js";

export const DEFAULT_LOW_STOCK = 3;

// The level at which a product counts as "low": its own setting, else the store default
export const thresholdFor = (product, owner) =>
  product.lowStockAlert ?? owner?.lowStockThreshold ?? DEFAULT_LOW_STOCK;

// Call after stock goes down (e.g. a paid order).
// Alerts the owner once per product when it reaches its low-stock level,
// and again only after it has been restocked above that level.
export const checkLowStock = async (productIds = []) => {
  const ids = [...new Set(productIds.filter(Boolean).map(String))];
  if (!ids.length) return;

  const products = await Product.find({ _id: { $in: ids }, stockCount: { $ne: null } });
  const byOwner = new Map();

  for (const p of products) {
    const key = String(p.user);
    if (!byOwner.has(key)) byOwner.set(key, []);
    byOwner.get(key).push(p);
  }

  for (const [userId, items] of byOwner) {
    const owner = await User.findById(userId).select("lowStockThreshold");
    const toAlert = []; // { id, name, stock, whole }

    for (const p of items) {
      const level = thresholdFor(p, owner);
      const choices = stockChoices(p);

      if (choices) {
        // Alert each choice once, and again only after it's restocked
        const notified = new Set(p.lowStockOptions || []);
        const low = choices.filter((c) => c.left <= level);
        const lowNow = low.map((c) => c.option);
        const fresh = low.filter((c) => !notified.has(c.option));
        for (const c of fresh) {
          toAlert.push({ id: p._id, name: `${p.name} — ${c.label}`, stock: c.left });
        }
        if (fresh.length > 0 || [...notified].some((o) => !lowNow.includes(o))) {
          await Product.updateOne({ _id: p._id }, { $set: { lowStockOptions: lowNow } });
        }
        continue;
      }

      if (p.stockCount <= level && !p.lowStockNotifiedAt) {
        toAlert.push({ id: p._id, name: p.name, stock: p.stockCount, whole: true });
      } else if (p.stockCount > level && p.lowStockNotifiedAt) {
        await Product.updateOne({ _id: p._id }, { $set: { lowStockNotifiedAt: null } });
      }
    }
    if (!toAlert.length) continue;

    const wholeIds = toAlert.filter((a) => a.whole).map((a) => a.id);
    if (wholeIds.length) {
      await Product.updateMany(
        { _id: { $in: wholeIds } },
        { $set: { lowStockNotifiedAt: new Date() } },
      );
    }

    const line = (a) => (a.stock <= 0 ? `• ${a.name} — *sold out*` : `• ${a.name} — *${a.stock} left*`);
    const allOut = toAlert.every((a) => a.stock <= 0);
    const title = allOut ? "⛔ Out of stock" : "⚠️ Low stock";

    // Dashboard notification
    try {
      await createNotification({
        userId,
        type: "system",
        title,
        message:
          toAlert.length === 1
            ? `${toAlert[0].name} ${toAlert[0].stock <= 0 ? "is sold out" : `has only ${toAlert[0].stock} left`}. Restock soon.`
            : `${toAlert.length} items are running low: ${toAlert.map((a) => a.name).join(", ")}`,
        link: "/dashboard/products",
        meta: { productIds: [...new Set(toAlert.map((a) => String(a.id)))] },
      });
    } catch (e) {
      console.error("Low-stock notification failed:", e.message);
    }

    // WhatsApp to the owner's linked number (best effort)
    try {
      const wa = await WhatsAppSettings.findOne({ user: userId }).select("connected phoneNumber");
      if (wa?.connected && wa.phoneNumber) {
        const { sendRawWhatsAppMessage } = await import("./whatsappService.js");
        await sendRawWhatsAppMessage(
          userId,
          wa.phoneNumber,
          `${title}\n\n${toAlert.map(line).join("\n")}\n\nUpdate your stock in Trackeet → Products.`,
        );
      }
    } catch (e) {
      console.log("Low-stock WhatsApp skipped:", e.message);
    }
  }
};


// Change stock for sold / returned items that are linked to products.
// sign = -1 when sold (stock goes down), +1 when returned (refund / deleted sale).
// Never goes below 0. Runs the low-stock check afterwards.
export const adjustStock = async (userId, items = [], sign = -1) => {
  const linked = items.filter((i) => i?.product && Number(i.quantity) > 0);
  if (!linked.length) return;

  for (const i of linked) {
    const p = await Product.findOneAndUpdate(
      { _id: i.product, user: userId, stockCount: { $ne: null } },
      { $inc: { stockCount: sign * Number(i.quantity) } },
      { new: true },
    );
    if (!p) continue; // unlimited stock or not this owner's product
    const stockCount = Math.max(0, p.stockCount);
    const set = { stockCount };
    if (stockCount === 0) set.inStock = false;
    else if (sign > 0) set.inStock = true;
    await Product.updateOne({ _id: p._id }, { $set: set });

    // Stock per size (e.g. Shoe Size 39) — found by name
    if (i.option) {
      const path = stockChoices(p)?.find((c) => c.option === i.option)?.path;
      if (path) {
        await Product.updateOne({ _id: p._id }, { $inc: { [path]: sign * Number(i.quantity) } });
        await Product.updateOne({ _id: p._id, [path]: { $lt: 0 } }, { $set: { [path]: 0 } });
      }
    }
  }

  await checkLowStock(linked.map((i) => i.product));
};