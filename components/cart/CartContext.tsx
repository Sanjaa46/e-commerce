"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type CartSummary = {
  /** Number of items (sum of quantities). */
  count: number;
  /** Cart total after discounts, before delivery, in whole tugrik — Voicollo's `cart_value`. */
  valueMnt: number;
};

type CartState = CartSummary & { update: (next: CartSummary) => void };

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ initial, children }: { initial: CartSummary; children: ReactNode }) {
  const [summary, setSummary] = useState(initial);
  const value = useMemo(() => ({ ...summary, update: setSummary }), [summary]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const state = useContext(CartContext);
  if (!state) throw new Error("useCart outside CartProvider");
  return state;
}
