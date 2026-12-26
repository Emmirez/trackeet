import mongoose from "mongoose";

// A store's own domain (Business & Enterprise plans). One per store.
const customDomainSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    domain: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isApex: { type: Boolean, default: false }, // trendova.com (true) vs shop.trendova.com (false)
    wwwDomain: { type: String, default: "" }, // www.trendova.com → redirects to domain
    status: { type: String, enum: ["pending", "active"], default: "pending" },
    verification: [{ _id: false, type: { type: String }, domain: String, value: String }],
    graceUntil: { type: Date, default: null }, // set when the plan drops below Business
    lastCheckedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export default mongoose.model("CustomDomain", customDomainSchema);