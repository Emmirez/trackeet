import mongoose from "mongoose";

const storeFaqSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    enabled: { type: Boolean, default: true },
    custom: { type: Boolean, default: false }, // owner saved their own questions
    items: [{ _id: false, q: String, a: String }],
  },
  { timestamps: true },
);

export default mongoose.model("StoreFaq", storeFaqSchema);