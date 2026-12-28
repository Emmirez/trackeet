import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    category: {
      type: String,
      enum: ["general", "invoicing", "whatsapp", "store", "support", "pricing"],
      default: "general",
    },
    message: { type: String, maxlength: 500 },
    isPublic: { type: Boolean, default: false }, // owner allowed it
    featured: { type: Boolean, default: false }, // admin approved for landing page
    adminReply: { type: String, default: null },
    repliedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export default mongoose.model("Feedback", feedbackSchema);
