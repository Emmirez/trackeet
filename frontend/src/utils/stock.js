const isCombo = (p) => p?.comboGroups?.length === 2 && p.comboStock?.length > 0;
const trackedOf = (p) => (p?.variants || []).find((v) => v.trackStock && v.options?.length);
const qtyOf = (n) => Math.max(0, Number(n) || 0);

// Stock for the buyer's full choice, or null if not tracked / not fully chosen
export const stockLeft = (product, chosen = {}) => {
  if (isCombo(product)) {
    const [g1, g2] = product.comboGroups;
    if (!chosen[g1] || !chosen[g2]) return null;
    return qtyOf(product.comboStock.find((c) => c.a === chosen[g1] && c.b === chosen[g2])?.qty);
  }
  const g = trackedOf(product);
  if (!g || !chosen[g.name]) return null;
  return qtyOf(g.stock?.[g.options.indexOf(chosen[g.name])]);
};

// Stock behind one option button, given what's already chosen in the other group
export const optionLeft = (product, group, option, chosen = {}) => {
  if (isCombo(product)) {
    const i = product.comboGroups.indexOf(group);
    if (i === -1) return null;
    const mine = i === 0 ? "a" : "b";
    const theirs = i === 0 ? "b" : "a";
    const other = chosen[product.comboGroups[1 - i]];
    return product.comboStock
      .filter((c) => c[mine] === option && (!other || c[theirs] === other))
      .reduce((s, c) => s + qtyOf(c.qty), 0);
  }
  const g = trackedOf(product);
  if (g?.name !== group) return null;
  return qtyOf(g.stock?.[g.options.indexOf(option)]);
};

// Every stock choice of a product (sizes, or size + color mixes), or null if not tracked
export const choicesFor = (p) => {
  if (isCombo(p)) {
    return {
      title: p.comboGroups.join(" + "),
      choices: p.comboStock.map((c) => ({
        option: `${c.a} / ${c.b}`,
        label: `${c.a}, ${c.b}`,
        left: qtyOf(c.qty),
      })),
    };
  }
  const g = trackedOf(p);
  if (!g) return null;
  return {
    title: g.name,
    choices: g.options.map((o, i) => ({ option: o, label: `${g.name} ${o}`, left: qtyOf(g.stock?.[i]) })),
  };
};