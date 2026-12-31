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

// What the customer pays. amountDue = goods + delivery paid online
export const checkoutTotal = (amountDue, opts = {}) => {
  if (!amountDue || amountDue <= 0) return { total: 0, fee: 0 };

  const commission =
    opts.commissionPayer === "customer"
      ? Math.round(amountDue * (opts.commissionRate || 0))
      : 0;
  const base = amountDue + commission;
  const total = opts.feePayer === "owner" ? base : passPaystackFee(base).total;

  return { total, fee: total - amountDue };
};

// method: "pickup" | "delivery" (home delivery) | "park" (park pickup / waybill, other states only)
// Returns { fee, label } or { error }
export const deliveryQuote = (opts, delivery = {}, subtotal = 0) => {
  if (!opts) return { error: "Checkout not available" };
  const { method, state, zone } = delivery;

  if (method === "pickup") {
    return opts.pickupEnabled ? { fee: 0, label: "Pickup (free)" } : { error: "Pickup not available" };
  }
  if (!state) return { error: "Select your state" };
  const sameState = !!opts.storeState && state === opts.storeState;
  const free = (label) => (opts.freeDeliveryAbove && subtotal >= opts.freeDeliveryAbove ? { fee: 0, label: `${label} (free)` } : null);

  if (method === "park") {
    if (!opts.parkPickupEnabled) return { error: "Park pickup not available" };
    if (sameState) return { error: `Park pickup is for orders outside ${opts.storeState}` };
    const label = `Park pickup in ${state}`;
    return free(label) || { fee: Math.max(0, Number(opts.parkPickupFee) || 0), label };
  }

  if (!opts.deliveryEnabled) return { error: "Home delivery not available" };

  let fee;
  let label;
  if (sameState) {
    if (zone === "same_city") {
      fee = opts.sameCityFee;
      label = `Home delivery within ${opts.storeCity || state}`;
    } else {
      fee = opts.sameStateFee;
      label = `Home delivery to another city in ${state}`;
    }
  } else {
    if (!opts.deliverOtherStates) return { error: `This store only delivers within ${opts.storeState}` };
    const custom = (opts.stateFees || []).find((s) => s.state === state);
    fee = custom ? custom.fee : opts.otherStatesFee;
    label = `Home delivery to ${state}`;
  }

  return free(label) || { fee: Math.max(0, Number(fee) || 0), label };
};