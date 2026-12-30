// Stock per option: one option group per product can track stock (e.g. Shoe Size).
// variant.stock[i] is the stock for variant.options[i].

// Stock left for the option the buyer chose, or null if the product doesn't track per option
export const optionStock = (product, attributes = {}) => {
  const count = (n) => Math.max(0, Number(n) || 0);

  // Two groups tracked (e.g. size + color)
  if (product?.comboGroups?.length === 2 && product.comboStock?.length) {
    const [g1, g2] = product.comboGroups;
    const a = attributes?.[g1];
    const b = attributes?.[g2];
    const idx = product.comboStock.findIndex((c) => c.a === a && c.b === b);
    return {
      idx,
      group: `${g1} + ${g2}`,
      option: a && b ? `${a} / ${b}` : undefined,
      left: idx === -1 ? 0 : count(product.comboStock[idx].qty),
      path: `comboStock.${idx}.qty`,
    };
  }

  const groups = product?.variants || [];
  const vi = groups.findIndex((v) => v.trackStock && v.options?.length);
  if (vi === -1) return null;
  const g = groups[vi];
  const option = attributes?.[g.name];
  const idx = g.options.indexOf(option);
  return {
    idx,
    group: g.name,
    option,
    left: idx === -1 ? 0 : count(g.stock?.[idx]),
    path: `variants.${vi}.stock.${idx}`,
  };
};

// Cleans variants from the product form. One tracked group = stock per option,
// two tracked groups = stock per mix (e.g. M + Red).
export const normalizeVariants = (variants) => {
  const none = { variants: [], total: null, comboGroups: [], comboStock: [] };
  if (!Array.isArray(variants)) return none;

  const list = variants
    .map((v) => ({
      ...v,
      name: String(v.name || "").trim(),
      options: (v.options || []).map((o) => String(o).trim()).filter(Boolean),
    }))
    .filter((v) => v.name && v.options.length);

  const tracked = list.filter((v) => v.trackStock).slice(0, 2);
  const count = (n) => Math.max(0, parseInt(n, 10) || 0);

  const clean = list.map((v) => {
    const single = tracked.length === 1 && v === tracked[0];
    return {
      name: v.name,
      options: v.options,
      trackStock: single,
      stock: single ? v.options.map((_, i) => count(v.stock?.[i])) : [],
    };
  });

  if (tracked.length === 2) {
    const [first, second] = tracked;
    const comboStock = first.options.flatMap((a) =>
      second.options.map((b) => ({ a, b, qty: count(first.combo?.[JSON.stringify([a, b])]) })),
    );
    return {
      variants: clean,
      total: comboStock.reduce((s, c) => s + c.qty, 0),
      comboGroups: [first.name, second.name],
      comboStock,
    };
  }

  const g = clean.find((v) => v.trackStock);
  return { ...none, variants: clean, total: g ? g.stock.reduce((s, n) => s + n, 0) : null };
};

// Every stock choice of a product, with where its number is saved
export const stockChoices = (product) => {
  const count = (n) => Math.max(0, Number(n) || 0);
  if (product?.comboGroups?.length === 2 && product.comboStock?.length) {
    return product.comboStock.map((c, i) => ({
      option: `${c.a} / ${c.b}`,
      label: `${c.a}, ${c.b}`,
      left: count(c.qty),
      path: `comboStock.${i}.qty`,
    }));
  }
  const groups = product?.variants || [];
  const vi = groups.findIndex((v) => v.trackStock && v.options?.length);
  if (vi === -1) return null;
  const g = groups[vi];
  return g.options.map((o, i) => ({
    option: o,
    label: `${g.name} ${o}`,
    left: count(g.stock?.[i]),
    path: `variants.${vi}.stock.${i}`,
  }));
};