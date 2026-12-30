import { useState } from "react";
import { Plus, X, Check } from "lucide-react";

// Ready-made variant types per business category
// Only things the customer chooses — fields already under "Details" are left out
const PRESETS = {
  fashion: ["Clothing Size", "Shoe Size", "Color"],
  electronics: ["Storage", "Color", "RAM"],
  furniture: ["Color", "Size"],
  grocery: ["Weight", "Pack size"],
  printing: ["Size", "Paper type", "Finish"],
  general: ["Size", "Color"],
};

// Tap-to-add suggestions for each variant type
const SUGGESTIONS = {
  size: {
    Clothing: ["XS", "S", "M", "L", "XL", "XXL", "3XL"],
    Shoes: ["37", "38", "39", "40", "41", "42", "43", "44", "45", "46"],
  },
  "clothing size": ["XS", "S", "M", "L", "XL", "XXL", "3XL"],
  "shoe size": ["37", "38", "39", "40", "41", "42", "43", "44", "45", "46"],
  color: [
    "Black", "White", "Red", "Blue", "Navy Blue", "Brown",
    "Green", "Grey", "Pink", "Beige", "Yellow", "Purple",
  ],
  material: ["Cotton", "Leather", "Denim", "Silk", "Polyester", "Linen", "Wool"],
  storage: ["64GB", "128GB", "256GB", "512GB", "1TB"],
  ram: ["4GB", "6GB", "8GB", "12GB", "16GB"],
  weight: ["250g", "500g", "1kg", "2kg", "5kg", "10kg"],
  "pack size": ["Single", "Pack of 2", "Pack of 6", "Pack of 12", "Carton"],
  "paper type": ["Matte", "Glossy", "Card stock", "Bond"],
  finish: ["Matte", "Glossy", "Laminated"],
};

const PLACEHOLDERS = {
  size: "e.g. M, L, XL",
  "clothing size": "e.g. M, L, XL",
  "shoe size": "e.g. 40, 41, 42",
  color: "e.g. Black, Navy Blue, Brown",
  material: "e.g. Cotton, Leather",
  storage: "e.g. 128GB, 256GB",
  ram: "e.g. 8GB",
  weight: "e.g. 500g, 1kg",
};

// Splits "Black, Navy Blue, Brown" into ["Black", "Navy Blue", "Brown"]
const splitOptions = (text) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function OptionInput({ variantName, onAdd }) {
  const [value, setValue] = useState("");
  const key = variantName?.trim().toLowerCase() || "";

  const submit = () => {
    const items = splitOptions(value);
    if (items.length) onAdd(items);
    setValue("");
  };

  return (
    <div className="flex items-center gap-2 w-full">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={PLACEHOLDERS[key] || "Type options, separated by commas"}
        className="input flex-1 py-2 text-sm"
      />
      <button
        type="button"
        onClick={submit}
        className="text-xs font-bold text-white bg-primary px-3 py-2 rounded-xl flex-shrink-0"
      >
        + Add
      </button>
    </div>
  );
}

function SuggestionChips({ variantName, selected, onToggle }) {
  const key = variantName?.trim().toLowerCase() || "";
  const entry = SUGGESTIONS[key];
  const groups = entry && !Array.isArray(entry) ? Object.keys(entry) : null;
  const [group, setGroup] = useState(groups?.[0] || null);

  if (!entry) return null;
  const activeGroup = groups ? (groups.includes(group) ? group : groups[0]) : null;
  const list = groups ? entry[activeGroup] : entry;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <p className="text-[11px] font-semibold text-dark-400">Tap to add:</p>
        {groups && (
          <div className="flex gap-1">
            {groups.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full transition-colors ${
                  activeGroup === g
                    ? "bg-primary text-white"
                    : "bg-white dark:bg-surface text-dark-400 border border-dark-200 dark:border-gray-600"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((opt) => {
          const active = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onToggle(opt)}
              className={`flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full border transition-all ${
                active
                  ? "bg-primary border-primary text-white"
                  : "bg-white dark:bg-surface border-dark-200 dark:border-gray-600 text-dark dark:text-white hover:border-primary"
              }`}
            >
              {active && <Check size={11} />}
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function VariantEditor({ category, variants = [], onChange, stockEnabled = false }) {
  const presets = PRESETS[category] || PRESETS.general;
  const usedNames = variants.map((v) => v.name.trim().toLowerCase());
  const available = presets.filter((p) => !usedNames.includes(p.toLowerCase()));

  const update = (index, patch) =>
    onChange(variants.map((v, i) => (i === index ? { ...v, ...patch } : v)));

  const addVariant = (name = "") => onChange([...variants, { name, options: [] }]);

  const removeVariant = (index) => onChange(variants.filter((_, i) => i !== index));

  const addOptions = (index, items) => {
    const current = variants[index].options;
    const lower = current.map((o) => o.toLowerCase());
    const fresh = items.filter((o) => !lower.includes(o.toLowerCase()));
    if (fresh.length) update(index, { options: [...current, ...fresh] });
  };

  // Up to two groups can track stock (e.g. size + color)
  const toggleTrack = (index) => {
    const on = variants.filter((v) => v.trackStock).length;
    onChange(
      variants.map((v, i) =>
        i === index ? { ...v, trackStock: !v.trackStock && on < 2 } : v,
      ),
    );
  };

  const setStock = (index, opt, val) =>
    update(index, {
      stock: { ...(variants[index].stock || {}), [opt]: String(val).replace(/\D/g, "") },
    });

  const toggleOption = (index, opt) => {
    const current = variants[index].options;
    update(index, {
      options: current.includes(opt)
        ? current.filter((o) => o !== opt)
        : [...current, opt],
    });
  };

  const tracked = variants
    .map((v, index) => ({ ...v, index }))
    .filter((v) => v.trackStock && v.options.length);
  const paired = tracked.length === 2;

  const setCombo = (key, val) =>
    update(tracked[0].index, {
      combo: { ...(tracked[0].combo || {}), [key]: val.replace(/\D/g, "") },
    });

  return (
    <div className="border-t border-dark-100 dark:border-gray-700 pt-3 space-y-3">
      <div>
        <p className="text-xs font-bold text-dark-400 uppercase tracking-wide">
          Variants <span className="normal-case font-medium">(optional)</span>
        </p>
        <p className="text-xs text-dark-400 mt-0.5">
          Let customers choose options like size or color.
        </p>
      </div>

      {/* One-tap variant types */}
      <div className="flex flex-wrap gap-2">
        {available.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => addVariant(name)}
            className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-primary-light dark:bg-primary/10 text-primary hover:bg-primary hover:text-white transition-colors"
          >
            <Plus size={12} /> {name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => addVariant("")}
          className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full border border-dashed border-dark-300 dark:border-gray-600 text-dark-400 hover:border-primary hover:text-primary transition-colors"
        >
          <Plus size={12} /> Custom
        </button>
      </div>

      {variants.map((variant, vi) => (
        <div key={vi} className="p-3 bg-gray-50 dark:bg-dark rounded-xl space-y-3">
          <div className="flex items-center gap-2">
            <input
              value={variant.name}
              onChange={(e) => update(vi, { name: e.target.value })}
              placeholder="Variant name, e.g. Shoe Size"
              className="input flex-1 py-2 text-sm font-semibold"
            />
            <button
              type="button"
              onClick={() => removeVariant(vi)}
              className="btn btn-ghost p-1.5 hover:text-danger flex-shrink-0"
              title="Remove variant"
            >
              <X size={14} />
            </button>
          </div>

          {variant.name.trim() &&
            usedNames.indexOf(variant.name.trim().toLowerCase()) !== vi && (
              <p className="text-[11px] text-danger -mt-1">
                Another group already has this name. Use a different one, e.g. "Clothing Size" and "Shoe Size".
              </p>
            )}

          <SuggestionChips
            variantName={variant.name}
            selected={variant.options}
            onToggle={(opt) => toggleOption(vi, opt)}
          />

          {/* Selected options — with a stock box when tracking stock */}
          {variant.options.length > 0 && variant.trackStock && !paired ? (    
            <div className="grid grid-cols-2 gap-2">
              {variant.options.map((opt) => (
                <div
                  key={opt}
                  className="flex items-center gap-2 bg-white dark:bg-surface border border-dark-200 dark:border-gray-600 rounded-xl pl-3 pr-1 py-1"
                >
                  <span className="text-xs font-semibold text-dark dark:text-white flex-1 truncate">
                    {opt}
                  </span>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={variant.stock?.[opt] ?? ""}
                    onChange={(e) => setStock(vi, opt, e.target.value)}
                    placeholder="0"
                    className="w-16 text-center rounded-lg border border-dark-200 dark:border-gray-600 bg-transparent py-1 outline-none focus:border-primary dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => toggleOption(vi, opt)}
                    className="text-dark-400 hover:text-danger p-1"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            variant.options.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {variant.options.map((opt) => (
                  <div
                    key={opt}
                    className="flex items-center gap-1 bg-white dark:bg-surface border border-dark-200 dark:border-gray-600 rounded-xl px-2.5 py-1"
                  >
                    <span className="text-xs font-semibold text-dark dark:text-white">{opt}</span>
                    <button
                      type="button"
                      onClick={() => toggleOption(vi, opt)}
                      className="text-dark-400 hover:text-danger transition-colors"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          <OptionInput variantName={variant.name} onAdd={(items) => addOptions(vi, items)} />

          {stockEnabled && variant.options.length > 0 && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <div>
                <p className="text-xs font-semibold text-dark dark:text-white">
                  📦 Track stock for each {variant.name || "option"}
                </p>
                <p className="text-[11px] text-dark-400">
                  Buyers can't pick an option that's sold out
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleTrack(vi)}
                className={`w-10 h-5 rounded-full relative flex-shrink-0 transition-colors ${
                  variant.trackStock ? "bg-primary" : "bg-gray-200 dark:bg-gray-700"
                }`}
              >
                <div
                  className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                    variant.trackStock ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          )}

          {variant.name.trim() && variant.options.length === 0 && (
            <p className="text-[11px] text-warning">
              Add at least one option, or remove this variant.
            </p>
          )}
        </div>
      ))}

      {stockEnabled && paired && (
        <div className="p-3 bg-gray-50 dark:bg-dark rounded-xl">
          <p className="text-xs font-semibold text-dark dark:text-white mb-2">
            📦 How many of each {tracked[0].name} + {tracked[1].name}?
          </p>
          <div className="overflow-x-auto">
            <table className="text-xs text-dark dark:text-white">
              <thead>
                <tr>
                  <th />
                  {tracked[1].options.map((b) => (
                    <th key={b} className="px-1 pb-1 font-semibold whitespace-nowrap">{b}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tracked[0].options.map((a) => (
                  <tr key={a}>
                    <th className="pr-2 text-left font-semibold whitespace-nowrap">{a}</th>
                    {tracked[1].options.map((b) => {
                      const key = JSON.stringify([a, b]);
                      return (
                        <td key={b} className="p-1">
                          <input
                            inputMode="numeric"
                            value={tracked[0].combo?.[key] ?? ""}
                            onChange={(e) => setCombo(key, e.target.value)}
                            placeholder="0"
                            className="w-14 text-center rounded-lg border border-dark-200 dark:border-gray-600 bg-transparent py-1.5 outline-none focus:border-primary"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}