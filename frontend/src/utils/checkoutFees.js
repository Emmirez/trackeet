// Mirrors the backend so customers see the same totals before paying.
// The backend always recalculates — these numbers are only for display.

export const fmtN = (n) => "₦" + Math.round(n || 0).toLocaleString("en-NG");

// Paystack local fee passed to the customer: 1.5% + ₦100 (₦100 waived under ₦2,500), capped at ₦2,000
export const passPaystackFee = (amount) => {
  if (!amount || amount <= 0) return { total: 0, fee: 0 };
  const rate = 0.015;
  const gross = (flat) => Math.ceil((amount + flat) / (1 - rate));
  let total = gross(0);
  if (total >= 2500) total = gross(100);
  if (total - amount > 2000) total = amount + 2000;
  return { total, fee: total - amount };
};

// Returns { fee, label } or { error }
export const deliveryQuote = (opts, delivery = {}, subtotal = 0) => {
  if (!opts) return { error: "Checkout not available" };
  const { method, state, zone } = delivery;

  if (method === "pickup") {
    return opts.pickupEnabled ? { fee: 0, label: "Pickup (free)" } : { error: "Pickup not available" };
  }
  if (!opts.deliveryEnabled) return { error: "Delivery not available" };
  if (!state) return { error: "Select your state" };

  let fee;
  let label;
  if (opts.storeState && state === opts.storeState) {
    if (zone === "same_city") {
      fee = opts.sameCityFee;
      label = `Delivery within ${opts.storeCity || state}`;
    } else {
      fee = opts.sameStateFee;
      label = `Delivery to another city in ${state}`;
    }
  } else {
    if (!opts.deliverOtherStates) return { error: `This store only delivers within ${opts.storeState}` };
    const custom = (opts.stateFees || []).find((s) => s.state === state);
    fee = custom ? custom.fee : opts.otherStatesFee;
    label = `Delivery to ${state}`;
  }

  if (opts.freeDeliveryAbove && subtotal >= opts.freeDeliveryAbove) {
    return { fee: 0, label: `${label} (free)` };
  }
  return { fee: Math.max(0, Number(fee) || 0), label };
};