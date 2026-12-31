import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Landmark, MapPin, Truck, Bus, Store, Plus, X, CheckCircle2, Loader2, Info } from "lucide-react";
import toast from "react-hot-toast";
import { checkoutAPI } from "../../services/api.js";
import RoundedSelect from "../../components/RoundedSelect.jsx";
import { NIGERIA_STATES } from "../../utils/nigeriaStates.js";

const Toggle = ({ checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${checked ? "bg-primary" : "bg-gray-300 dark:bg-gray-600"}`}
  >
    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
  </button>
);

const FeeInput = ({ label, value, onChange, hint }) => (
  <div>
    <label className="input-label">{label}</label>
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-dark-400 text-sm">₦</span>
      <input
        type="number"
        min="0"
        inputMode="numeric"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="input pl-8"
        placeholder="0"
      />
    </div>
    {hint && <p className="text-[11px] text-dark-400 mt-1">{hint}</p>}
  </div>
);

const RadioGroup = ({ title, value, onChange, options }) => (
  <div className="space-y-2">
    <p className="text-sm font-semibold text-dark dark:text-white">{title}</p>
    {options.map((o) => (
      <label key={o.value} className="flex items-center gap-3 cursor-pointer">
        <input
          type="radio"
          name={title}
          checked={value === o.value}
          onChange={() => onChange(o.value)}
          className="w-4 h-4 accent-primary"
        />
        <span className="text-sm text-dark dark:text-white">{o.label}</span>
      </label>
    ))}
  </div>
);

export default function CheckoutSettingsPanel() {
  const qc = useQueryClient();
  const [form, setForm] = useState(null);
  const [bank, setBank] = useState({ code: "", name: "" });
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [resolving, setResolving] = useState(false);
  const [editingPayout, setEditingPayout] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["checkout-settings"],
    queryFn: () => checkoutAPI.getSettings().then((r) => r.data),
  });

  const { data: bankData } = useQuery({
    queryKey: ["paystack-banks"],
    queryFn: () => checkoutAPI.getBanks().then((r) => r.data.banks),
    staleTime: 60 * 60 * 1000,
  });

  useEffect(() => {
    if (data?.settings && !form) {
      const s = data.settings;
      setForm({
        storeState: s.storeState || "",
        storeCity: s.storeCity || "",
        pickupEnabled: s.pickupEnabled,
        pickupAddress: s.pickupAddress || "",
        deliveryEnabled: s.deliveryEnabled,
        sameCityFee: s.sameCityFee ?? "",
        sameStateFee: s.sameStateFee ?? "",
        otherStatesFee: s.otherStatesFee ?? "",
        deliverOtherStates: s.deliverOtherStates,
        stateFees: s.stateFees || [],
        freeDeliveryAbove: s.freeDeliveryAbove ?? "",
        parkPickupEnabled: !!s.parkPickupEnabled,
        parkPickupFee: s.parkPickupFee ?? "",
        payRiderEnabled: !!s.payRiderEnabled,
        remindUnpaid: s.remindUnpaid !== false,
        feePayer: s.feePayer || "customer",
        commissionPayer: s.commissionPayer || "owner",
      });
    }
  }, [data, form]);

  // Look up the account name once 10 digits + bank are entered
  useEffect(() => {
    setAccountName("");
    if (accountNumber.length !== 10 || !bank.code) return;
    let cancelled = false;
    setResolving(true);
    checkoutAPI
      .resolveAccount({ accountNumber, bankCode: bank.code })
      .then((r) => !cancelled && setAccountName(r.data.accountName))
      .catch((e) => !cancelled && toast.error(e.response?.data?.message || "Couldn't verify account"))
      .finally(() => !cancelled && setResolving(false));
    return () => {
      cancelled = true;
    };
  }, [accountNumber, bank.code]);

  const { mutate: saveSettings, isPending: saving } = useMutation({
    mutationFn: () => checkoutAPI.updateSettings(form),
    onSuccess: () => {
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["checkout-settings"] });
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save settings"),
  });

  const { mutate: savePayout, isPending: savingPayout } = useMutation({
    mutationFn: () => checkoutAPI.savePayout({ accountNumber, bankCode: bank.code, bankName: bank.name }),
    onSuccess: () => {
      toast.success("Payout account saved");
      setEditingPayout(false);
      setAccountNumber("");
      qc.invalidateQueries({ queryKey: ["checkout-settings"] });
    },
    onError: (e) => toast.error(e.response?.data?.message || "Couldn't save payout account"),
  });

  if (isLoading || !form) {
    return (
      <div className="card text-center py-10">
        <Loader2 size={24} className="animate-spin text-primary mx-auto" />
      </div>
    );
  }

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const payout = data.settings.payout || {};
  const hasPayout = !!payout.subaccountCode;
  const usedStates = form.stateFees.map((s) => s.state);

  return (
    <div className="space-y-4">
      {/* Status */}
      <div className={`card-sm flex items-start gap-3 ${data.ready ? "border border-success/30" : ""}`}>
        {data.ready ? (
          <CheckCircle2 size={20} className="text-success flex-shrink-0 mt-0.5" />
        ) : (
          <Info size={20} className="text-primary flex-shrink-0 mt-0.5" />
        )}
        <div className="text-sm">
          <p className="font-bold text-dark dark:text-white">
            {data.ready ? "Online payment is live on your store" : "Set up online payment"}
          </p>
          <p className="text-dark-400 text-xs mt-0.5">
            Customers pay with Paystack (card, transfer or USSD) and the money goes straight to your bank.
            {form.feePayer === "owner" ? "You cover" : "Customers cover"} Paystack's fee, and{" "}
            {form.commissionPayer === "customer" ? "customers pay" : "you pay"} a {data.feePercent ?? 1}%
            service fee on each online sale. Payments reach your bank the next business day (weekends and
            public holidays excluded).
            {data.feePercent === 0.5 && " Upgrade to any paid plan to pay only 0.2%."}  
          </p>
        </div>
      </div>

      {/* Payout account */}
      <div className="card space-y-4">
        <div className="flex items-center gap-2">
          <Landmark size={18} className="text-primary" />
          <h2 className="font-bold text-dark dark:text-white">Payout account</h2>
        </div>

        {hasPayout && !editingPayout ? (
          <div className="flex items-center justify-between gap-3 bg-gray-50 dark:bg-dark rounded-xl p-4">
            <div className="min-w-0">
              <p className="font-bold text-dark dark:text-white truncate">{payout.accountName}</p>
              <p className="text-xs text-dark-400">
                {payout.bankName} · ****{payout.accountNumber?.slice(-4)}
              </p>
            </div>
            <button onClick={() => setEditingPayout(true)} className="btn btn-ghost btn-sm flex-shrink-0">
              Change
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="input-label">Bank</label>
              <RoundedSelect
                value={bank.code}
                onChange={(code, o) => setBank({ code, name: o.label })}
                options={(bankData || []).map((b) => ({ value: b.code, label: b.name }))}
                placeholder={bankData ? "Select your bank" : "Loading banks..."}
                searchable
              />
            </div>
            <div>
              <label className="input-label">Account number</label>
              <input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                placeholder="10-digit account number"
                className="input"
              />
            </div>
            {(resolving || accountName) && (
              <div className="flex items-center gap-2 text-sm">
                {resolving ? (
                  <>
                    <Loader2 size={14} className="animate-spin text-primary" /> Checking account...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} className="text-success" />
                    <span className="font-bold text-dark dark:text-white">{accountName}</span>
                  </>
                )}
              </div>
            )}
            <div className="flex gap-2">
              {hasPayout && (
                <button onClick={() => setEditingPayout(false)} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
              )}
              <button
                onClick={() => savePayout()}
                disabled={!accountName || savingPayout}
                className="btn btn-primary btn-sm flex-1"
              >
                {savingPayout ? "Saving..." : "Save payout account"}
              </button>
            </div>
            <p className="text-[11px] text-dark-400">
              Make sure the account name above is yours before saving.
            </p>
          </div>
        )}
      </div>

      {/* Location */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2">
          <MapPin size={18} className="text-primary" />
          <h2 className="font-bold text-dark dark:text-white">Store location</h2>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="input-label">State</label>
            <RoundedSelect value={form.storeState} onChange={set("storeState")} options={NIGERIA_STATES} placeholder="Select state" />
          </div>
          <div>
            <label className="input-label">City</label>
            <input value={form.storeCity} onChange={(e) => set("storeCity")(e.target.value)} placeholder="e.g. Warri" className="input" />
          </div>
        </div>
      </div>

      {/* Pickup */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store size={18} className="text-primary" />
            <h2 className="font-bold text-dark dark:text-white">Pickup (free)</h2>
          </div>
          <Toggle checked={form.pickupEnabled} onChange={set("pickupEnabled")} />
        </div>
        {form.pickupEnabled && (
          <div>
            <label className="input-label">Pickup address</label>
            <textarea
              value={form.pickupAddress}
              onChange={(e) => set("pickupAddress")(e.target.value)}
              rows={2}
              placeholder="e.g. Shop 12, Okumagba Avenue, Warri"
              className="input resize-none"
            />
          </div>
        )}
      </div>

      {/* Delivery */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck size={18} className="text-primary" />
            <h2 className="font-bold text-dark dark:text-white">Home delivery</h2>
          </div>
          <Toggle checked={form.deliveryEnabled} onChange={set("deliveryEnabled")} />
        </div>

        {form.deliveryEnabled && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <FeeInput
                label={`Within ${form.storeCity || "your city"}`}
                value={form.sameCityFee}
                onChange={set("sameCityFee")}
              />
              <FeeInput
                label={`Other cities in ${form.storeState || "your state"}`}
                value={form.sameStateFee}
                onChange={set("sameStateFee")}
              />
            </div>

            <div className="flex items-center justify-between gap-3 bg-gray-50 dark:bg-dark rounded-xl px-4 py-3">
              <p className="text-sm font-semibold text-dark dark:text-white">Deliver to other states</p>
              <Toggle checked={form.deliverOtherStates} onChange={set("deliverOtherStates")} />
            </div>

            {form.deliverOtherStates && (
              <>
                <FeeInput
                  label="Other states (default)"
                  value={form.otherStatesFee}
                  onChange={set("otherStatesFee")}
                  hint="Used for every state without a custom price below."
                />

                <div className="space-y-2">
                  <p className="input-label mb-0">Custom prices for specific states (optional)</p>
                  {form.stateFees.map((row, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <RoundedSelect
                        className="flex-1"
                        value={row.state}
                        onChange={(v) =>
                          set("stateFees")(form.stateFees.map((r, j) => (j === i ? { ...r, state: v } : r)))
                        }
                        options={NIGERIA_STATES.filter(
                          (s) => s !== form.storeState && (s === row.state || !usedStates.includes(s)),
                        )}
                        placeholder="State"
                      />
                      <div className="relative w-32">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400 text-sm">₦</span>
                        <input
                          type="number"
                          min="0"
                          value={row.fee}
                          onChange={(e) =>
                            set("stateFees")(
                              form.stateFees.map((r, j) => (j === i ? { ...r, fee: e.target.value } : r)),
                            )
                          }
                          className="input pl-7"
                          placeholder="0"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => set("stateFees")(form.stateFees.filter((_, j) => j !== i))}
                        className="btn btn-ghost p-2 hover:text-danger"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => set("stateFees")([...form.stateFees, { state: "", fee: "" }])}
                    className="flex items-center gap-1 text-xs font-semibold text-primary"
                  >
                    <Plus size={14} /> Add state price
                  </button>
                </div>
              </>
            )}

            <FeeInput
              label="Free delivery on orders above (optional)"
              value={form.freeDeliveryAbove}
              onChange={set("freeDeliveryAbove")}
              hint="Leave empty to always charge delivery."
            />

            <div className="flex items-center justify-between gap-3 bg-gray-50 dark:bg-dark rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-dark dark:text-white">Let buyers pay the rider</p>
                <p className="text-xs text-dark-400">
                  Buyer pays for the goods online and pays the delivery fee to your rider directly.
                </p>
              </div>
              <Toggle checked={form.payRiderEnabled} onChange={set("payRiderEnabled")} />
            </div>
          </>
        )}
      </div>

      {/* Park pickup (waybill) */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bus size={18} className="text-primary" />
            <h2 className="font-bold text-dark dark:text-white">Park pickup (waybill)</h2>
          </div>
          <Toggle checked={form.parkPickupEnabled} onChange={set("parkPickupEnabled")} />
        </div>
        <p className="text-xs text-dark-400">
          For buyers outside {form.storeState || "your state"}. You send the order with a transport company and the
          buyer collects it at their motor park. You add the waybill number when you mark it shipped.
        </p>
        {form.parkPickupEnabled && (
          <FeeInput
            label="Park pickup fee"
            value={form.parkPickupFee}
            onChange={set("parkPickupFee")}
            hint="One price for any state outside yours. Your free-delivery amount applies here too."
          />
        )}
      </div>

            {/* Checkout payment preferences */}
      <div className="card space-y-4">
        <h2 className="font-bold text-dark dark:text-white">Checkout payment preferences</h2>
        <RadioGroup
          title="Who pays the payment processing fee?"
          value={form.feePayer}
          onChange={set("feePayer")}
          options={[
            { value: "customer", label: "Customer pays" },
            { value: "owner", label: "Store owner pays" },
          ]}
        />
        <div className="border-t border-gray-100 dark:border-white/10 pt-4">
          <RadioGroup
            title="Who pays the Trackeet commission?"
            value={form.commissionPayer}
            onChange={set("commissionPayer")}
            options={[
              { value: "owner", label: "Store owner pays" },
              { value: "customer", label: "Customer pays" },
            ]}
          />
        </div>
      </div>

      {/* Unpaid checkout reminder */}
      <div className="card">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-dark dark:text-white">🔔 Remind unpaid customers</h2>
            <p className="text-xs text-dark-400 mt-0.5">
              If a customer starts checkout but doesn't pay, send them one WhatsApp reminder with a payment link
              after 1 hour.
            </p>
          </div>
          <Toggle checked={form.remindUnpaid} onChange={set("remindUnpaid")} />
        </div>
      </div>

      <button onClick={() => saveSettings()} disabled={saving} className="btn btn-primary w-full">
        {saving ? "Saving..." : "Save settings"}
      </button>
    </div>
  );
}