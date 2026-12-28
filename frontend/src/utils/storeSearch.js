// Forgiving product search for store pages.
// - every word the buyer types must match somewhere (name, description, category, tags, sizes/colours)
// - partial words work: "snea" → Sneakers
// - singular/plural both work: "caps" → Cap, "cap" → Caps
// - small typos work: "snekers" → Sneakers, "handbg" → Handbag

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const stem = (w) => (w.length > 4 && w.endsWith("es") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);

// Edit distance, stopping early once it's clearly too far
const closeEnough = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
};

// All searchable text for one product (cached per product object)
const cache = new WeakMap();
const productWords = (p) => {
  if (cache.has(p)) return cache.get(p);
  const parts = [p.name, p.description, p.category, ...(p.tags || [])];
  const collect = (v) => {
    if (!v) return;
    if (typeof v === "string" || typeof v === "number") parts.push(String(v));
    else if (Array.isArray(v)) v.forEach(collect);
    else if (typeof v === "object") Object.values(v).forEach(collect);
  };
  collect(p.variants); // sizes, colours, options
  collect(p.attributes);
  const text = norm(parts.join(" "));
  const words = [...new Set(text.split(" ").filter(Boolean))];
  const out = { text, words, stems: words.map(stem) };
  cache.set(p, out);
  return out;
};

const wordMatches = (q, data) => {
  if (data.text.includes(q)) return true; // partial word anywhere ("snea")
  const qs = stem(q);
  if (data.stems.some((s) => s === qs || s.startsWith(qs))) return true; // plurals
  if (q.length < 4) return false; // too short to guess typos
  const max = q.length >= 7 ? 2 : 1;
  return data.stems.some(
    (s) => closeEnough(qs, s, max) || (qs.length >= 5 && s.length > qs.length && closeEnough(qs, s.slice(0, qs.length), max)),
  );
};

export const matchesSearch = (product, search) => {
  const q = norm(search);
  if (!q) return true;
  const data = productWords(product);
  return q.split(" ").every((w) => wordMatches(w, data));
};