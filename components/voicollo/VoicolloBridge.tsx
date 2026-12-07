"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart/CartContext";
import { whenVoicolloReady } from "./bridge";

/** Reports what the site told the widget, for /lab ("Context sent: cart_value … · identity: …"). */
function report(
  cartValue: number,
  path: string,
  reason: "load" | "change",
  widgetReady: boolean,
  identity: string | null,
) {
  const body = JSON.stringify({ cart_value: cartValue, path, reason, widget_ready: widgetReady, identity });
  try {
    if (navigator.sendBeacon?.("/api/lab/context", new Blob([body], { type: "text/plain;charset=UTF-8" }))) return;
  } catch {}
  void fetch("/api/lab/context", {
    method: "POST",
    body,
    headers: { "content-type": "text/plain;charset=UTF-8" },
    keepalive: true,
  }).catch(() => {});
}

/**
 * Sends `setContext({ cart_value })` after `voicollo:ready`, on every page load and
 * every cart change (docs/03 §1.3). `cart_value` is whole tugrik, 0 when empty.
 * `identity` is the `sub` of the identity token the page carried (never the token).
 */
export function VoicolloBridge({ enabled, identity = null }: { enabled: boolean; identity?: string | null }) {
  const { valueMnt } = useCart();
  const pathname = usePathname() ?? "/";
  const last = useRef<{ path: string; value: number } | null>(null);

  useEffect(() => {
    const reason = last.current && last.current.path === pathname ? "change" : "load";
    last.current = { path: pathname, value: valueMnt };
    if (!enabled) {
      report(valueMnt, pathname, reason, false, identity);
      return;
    }
    return whenVoicolloReady((api) => {
      api.setContext({ cart_value: valueMnt });
      report(valueMnt, pathname, reason, true, identity);
    });
  }, [enabled, identity, pathname, valueMnt]);

  return null;
}
