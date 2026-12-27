import mongoose from "mongoose";

// Help guides shown in the dashboard Help panel and on the public /help page
const helpArticleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: {
      type: String,
      enum: ["getting-started", "store", "orders", "invoices", "whatsapp", "domain", "billing"],
      default: "getting-started",
    },
    summary: { type: String, default: "" }, // one line shown in lists
    body: { type: String, default: "" }, // simple text: blank line = new paragraph, "1." steps, "- " bullets, **bold**
    pages: [{ type: String }], // dashboard pages where this guide is suggested, e.g. "products", "orders"
    link: { type: String, default: "" }, // "Take me there" path, e.g. /dashboard/products
    keywords: { type: String, default: "" }, // extra search words
    order: { type: Number, default: 100 },
    published: { type: Boolean, default: true },
    helpful: { type: Number, default: 0 },
    notHelpful: { type: Number, default: 0 },
  },
  { timestamps: true },
);

helpArticleSchema.index({ title: "text", summary: "text", body: "text", keywords: "text" });

export default mongoose.model("HelpArticle", helpArticleSchema);