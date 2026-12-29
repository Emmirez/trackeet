import { createContext, useContext, useState, useEffect } from "react";

const CartContext = createContext();

export function CartProvider({ children, storeName, requireOptions = false, closed = false }) {
  const storageKey = `cart_${storeName}`;

  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch {
      return [];
    }
  });

  // Save to localStorage whenever items change
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(items));
  }, [items, storageKey]);

  // Each cart line = product + chosen options (e.g. Size 40 and Size 42 are separate lines)
  const variantKey = (v = {}) =>
    Object.keys(v)
      .filter((k) => v[k])
      .sort()
      .map((k) => `${k}:${v[k]}`)
      .join("|");
  const lineOf = (i) => i.lineId || i._id;

  const addItem = (product, quantity = 1, variants = {}) => {
    // Store closed by the owner → nothing is added
    if (closed) {
      window.dispatchEvent(new Event("trackeet:store-closed"));
      return false;
    }
    const groups = Array.isArray(product.variants) ? product.variants : [];

    // One-option groups (e.g. a single colour) are filled in automatically
    const auto = requireOptions
      ? Object.fromEntries(
          groups.filter((v) => v.options?.length === 1).map((v) => [v.name, v.options[0]]),
        )
      : {};
    variants = { ...auto, ...variants };
    const vk = variantKey(variants);

    // A real choice (2+ options) is missing → open the product instead of adding
    const needsChoice = groups.some((v) => v.options?.length > 1 && !variants[v.name]);
    if (requireOptions && needsChoice) {
      window.dispatchEvent(
        new CustomEvent("trackeet:choose-options", { detail: product }),
      );
      return false;
    }
    // Don't add more than what's left (chosen size, or the product total)
    const tracked = groups.find((v) => v.trackStock && v.options?.length);
    let maxQty = product.stockCount ?? null;
    if (tracked && variants[tracked.name]) {
      const i = tracked.options.indexOf(variants[tracked.name]);
      maxQty = i === -1 ? 0 : Math.max(0, Number(tracked.stock?.[i]) || 0);
    }
    if (maxQty === 0) return false;
    const cap = (n) => (maxQty !== null ? Math.min(maxQty, n) : n);

    const lineId = vk ? `${product._id}__${vk}` : product._id;
    setItems((prev) => {
      const exists = prev.find((i) => lineOf(i) === lineId);
      if (exists) {
        return prev.map((i) =>
          lineOf(i) === lineId ? { ...i, quantity: cap(i.quantity + quantity) } : i,
        );
      }
      return [
        ...prev,
        { ...product, lineId, variants: vk ? variants : undefined, quantity: cap(quantity), maxQty },
      ];
    });
  };

  // Pass the cart line's lineId (old items without one use _id)
  const removeItem = (lineId) => {
    setItems((prev) => prev.filter((i) => lineOf(i) !== lineId));
  };

  const updateQuantity = (lineId, quantity) => {
    if (quantity < 1) return removeItem(lineId);
    setItems((prev) =>
      prev.map((i) =>
        lineOf(i) === lineId
          ? { ...i, quantity: i.maxQty != null ? Math.min(i.maxQty, quantity) : quantity }
          : i,
      ),
    );
  };

  const clearCart = () => setItems([]);

  const totalItems = items.reduce((s, i) => s + i.quantity, 0);
  const totalPrice = items.reduce((s, i) => s + i.price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        totalItems,
        totalPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
