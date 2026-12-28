import { createContext, useContext, useState, useEffect } from "react";

const CartContext = createContext();

export function CartProvider({ children, storeName, requireOptions = false }) {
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
    const vk = variantKey(variants);

    // Product has sizes/colours but none chosen → open the product instead of adding
    const hasOptions =
      Array.isArray(product.variants) &&
      product.variants.some((v) => v.options?.length);
    if (requireOptions && hasOptions && !vk) {
      window.dispatchEvent(
        new CustomEvent("trackeet:choose-options", { detail: product }),
      );
      return false;
    }
    const lineId = vk ? `${product._id}__${vk}` : product._id;
    setItems((prev) => {
      const exists = prev.find((i) => lineOf(i) === lineId);
      if (exists) {
        return prev.map((i) =>
          lineOf(i) === lineId ? { ...i, quantity: i.quantity + quantity } : i,
        );
      }
      return [
        ...prev,
        { ...product, lineId, variants: vk ? variants : undefined, quantity },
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
      prev.map((i) => (lineOf(i) === lineId ? { ...i, quantity } : i)),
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
