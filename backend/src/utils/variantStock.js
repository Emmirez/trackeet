// Stock per option: one option group per product can track stock (e.g. Shoe Size).
// variant.stock[i] is the stock for variant.options[i].

// Stock left for the option the buyer chose, or null if the product doesn't track per option
export const optionStock = (product, attributes = {}) => {
  const groups = product?.variants || [];
  const vi = groups.findIndex((v) => v.trackStock && v.options?.length);
  if (vi === -1) return null;
  const g = groups[vi];
  const option = attributes?.[g.name];
  const idx = g.options.indexOf(option);
  return {
    vi,
    idx,
    group: g.name,
    option,
    left: idx === -1 ? 0 : Math.max(0, Number(g.stock?.[idx]) || 0),
  };
};

// Cleans variants from the product form. Returns the total when one group tracks stock.
export const normalizeVariants = (variants) => {
  if (!Array.isArray(variants)) return { variants: [], total: null };
  let tracking = false;
  const clean = variants
    .map((v) => {
      const options = (v.options || []).map((o) => String(o).trim()).filter(Boolean);
      const track = !!v.trackStock && !tracking && options.length > 0;
      if (track) tracking = true;
      return {
        name: String(v.name || "").trim(),
        options,
        trackStock: track,
        stock: track
          ? options.map((_, i) => Math.max(0, parseInt(v.stock?.[i], 10) || 0))
          : [],
      };
    })
    .filter((v) => v.name && v.options.length);
  const g = clean.find((v) => v.trackStock);
  return { variants: clean, total: g ? g.stock.reduce((s, n) => s + n, 0) : null };
};