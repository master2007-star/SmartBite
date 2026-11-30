import { createContext, useContext, useEffect, useMemo, useState } from "react";

const CartContext = createContext(null);
const KEY = (uid) => `smartbite:cart:${uid}`;

// One cart per user, one stall per cart.
export function CartProvider({ userId, children }) {
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY(userId))) || { stallId: null, lines: [] }; } catch { return { stallId: null, lines: [] }; }
  });

  useEffect(() => { localStorage.setItem(KEY(userId), JSON.stringify(cart)); }, [cart, userId]);

  const value = useMemo(() => {
    const setQty = (stallId, item, qty) => setCart((c) => {
      const base = c.stallId && c.stallId !== stallId ? [] : c.lines;
      const exists = base.some((l) => l.itemId === item.id);
      const lines = exists
        ? base.map((l) => (l.itemId === item.id ? { ...l, qty } : l)).filter((l) => l.qty > 0)
        : qty > 0 ? [...base, { itemId: item.id, name: item.name, price: item.price, qty }] : base;
      return { stallId: lines.length ? stallId : null, lines };
    });
    const qtyOf = (itemId) => cart.lines.find((l) => l.itemId === itemId)?.qty || 0;
    const count = cart.lines.reduce((s, l) => s + l.qty, 0);
    const subtotal = cart.lines.reduce((s, l) => s + l.qty * l.price, 0);
    const clear = () => setCart({ stallId: null, lines: [] });
    return { cart, setQty, qtyOf, count, subtotal, clear };
  }, [cart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
