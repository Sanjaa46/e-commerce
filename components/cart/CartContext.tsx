"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { CartView } from "@/lib/cart/types";

/*
 * Client cart state. Every change goes through /api/cart and replaces the whole
 * view with the server's answer, so prices and limits always come from the catalog.
 */

type Result = { ok: true } | { ok: false; error: string; minTotalMnt?: number };

type CartState = CartView & {
  open: boolean;
  setOpen: (open: boolean) => void;
  busy: boolean;
  /** Message for the polite live region (added, updated, errors). */
  notice: string;
  add: (variantId: number, qty: number, label: string) => Promise<Result>;
  setQty: (lineId: number, qty: number) => Promise<Result>;
  remove: (lineId: number) => Promise<Result>;
  applyPromo: (code: string) => Promise<Result>;
  removePromo: () => Promise<Result>;
  replace: (view: CartView) => void;
};

const CartContext = createContext<CartState | null>(null);

export function CartProvider({
  initial,
  locale,
  messages,
  children,
}: {
  initial: CartView;
  locale: string;
  messages: { added: string; updated: string; failed: string };
  children: ReactNode;
}) {
  const [view, setView] = useState<CartView>(initial);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const inflight = useRef(0);

  const call = useCallback(
    async (
      method: string,
      path: string,
      body?: unknown,
    ): Promise<{ cart?: CartView; error?: string | null; minTotalMnt?: number }> => {
      inflight.current++;
      setBusy(true);
      try {
        const response = await fetch(`${path}${path.includes("?") ? "&" : "?"}lang=${locale}`, {
          method,
          headers: body === undefined ? undefined : { "content-type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
          credentials: "same-origin",
        });
        const json = (await response.json().catch(() => ({}))) as { cart?: CartView; error?: string | null };
        if (json.cart) setView(json.cart);
        if (!response.ok && !json.error) return { error: "generic" };
        return json;
      } catch {
        return { error: "generic" };
      } finally {
        inflight.current--;
        if (inflight.current === 0) setBusy(false);
      }
    },
    [locale],
  );

  const result = useCallback(
    (json: { error?: string | null; minTotalMnt?: number }): Result =>
      json.error ? { ok: false, error: json.error, minTotalMnt: json.minTotalMnt } : { ok: true },
    [],
  );

  const value = useMemo<CartState>(
    () => ({
      ...view,
      open,
      setOpen,
      busy,
      notice,
      replace: setView,
      add: async (variantId, qty, label) => {
        const json = await call("POST", "/api/cart/lines", { variantId, qty });
        if (!json.error) {
          setNotice(messages.added.replace("{name}", label));
          setOpen(true);
        } else setNotice(messages.failed);
        return result(json);
      },
      setQty: async (lineId, qty) => {
        const json = await call("PATCH", `/api/cart/lines/${lineId}`, { qty });
        setNotice(json.error ? messages.failed : messages.updated);
        return result(json);
      },
      remove: async (lineId) => {
        const json = await call("DELETE", `/api/cart/lines/${lineId}`);
        setNotice(json.error ? messages.failed : messages.updated);
        return result(json);
      },
      applyPromo: async (code) => result(await call("POST", "/api/cart/promo", { code })),
      removePromo: async () => result(await call("DELETE", "/api/cart/promo")),
    }),
    [view, open, busy, notice, call, result, messages],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const state = useContext(CartContext);
  if (!state) throw new Error("useCart outside CartProvider");
  return state;
}
