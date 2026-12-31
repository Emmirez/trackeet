import mongoose from "mongoose";

// Per-store delivery + Paystack payout settings for storefront checkout
const checkoutSettingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },

    // Store location (used to work out delivery zones)
    storeState: { type: String, default: "" },
    storeCity: { type: String, default: "" },

    // Pickup
    pickupEnabled: { type: Boolean, default: true },
    pickupAddress: { type: String, default: "" },

    // Delivery fees (₦)
    deliveryEnabled: { type: Boolean, default: true },
    sameCityFee: { type: Number, default: 0 },
    sameStateFee: { type: Number, default: 0 },
    otherStatesFee: { type: Number, default: 0 },
    deliverOtherStates: { type: Boolean, default: true },
    stateFees: [
      {
        _id: false,
        state: { type: String, required: true },
        fee: { type: Number, required: true, min: 0 },
      },
    ],
    freeDeliveryAbove: { type: Number, default: null }, // null = off

    // Park pickup (waybill) for other states + pay-the-rider option
    parkPickupEnabled: { type: Boolean, default: false },
    parkPickupFee: { type: Number, default: 0 },
    payRiderEnabled: { type: Boolean, default: false },
    remindUnpaid: { type: Boolean, default: true }, // WhatsApp nudge for unpaid checkouts

        // Checkout payment preferences
    feePayer: { type: String, enum: ["customer", "owner"], default: "customer" },
    commissionPayer: { type: String, enum: ["customer", "owner"], default: "owner" },

    // Paystack payout (split payments)
    payout: {
      bankCode: { type: String, default: "" },
      bankName: { type: String, default: "" },
      accountNumber: { type: String, default: "" },
      accountName: { type: String, default: "" },
      subaccountCode: { type: String, default: "" },
    },
  },
  { timestamps: true },
);

export default mongoose.model("CheckoutSettings", checkoutSettingsSchema);