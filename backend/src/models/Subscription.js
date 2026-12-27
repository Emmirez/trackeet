import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    plan: {
      type: String,
      enum: ["starter", "business", "enterprise"],
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "expired", "cancelled", "pending", "scheduled", "replaced", "activating"],
      default: "pending",
    },
    amount: { type: Number, required: true },
    annual: { type: Boolean, default: false },
    startDate: { type: Date },
    endDate: { type: Date },
    paystackRef: { type: String },
    flutterwaveRef: { type: String },
    paymentMethod: {
      type: String,
      enum: ["paystack", "flutterwave", "bank_transfer", "stripe"],
    },
    paymentVerified: { type: Boolean, default: false },
    changeType: { type: String }, // new | upgrade | downgrade | renew
    credit: { type: Number, default: 0 }, // credit for unused days of the previous plan
    freeMonthsUsed: { type: Number, default: 0 },
    replacedAt: { type: Date }, // when an upgrade replaced this plan
  },
  { timestamps: true },
);

export default mongoose.model("Subscription", subscriptionSchema);
