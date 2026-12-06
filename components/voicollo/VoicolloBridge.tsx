"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart/CartContext";
import { whenVoicolloReady } from "./bridge";

/** Reports what the site told the widget, for /lab ("Context sent: cart_value …"). */
function report(cartValue: number, path: string, reason: "load" | "change", widgetReady: boolean) {
  const body = JSON.stringify({ cart_value: cartValue, path, reason, widget_ready: widgetReady });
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
 */
export function VoicolloBridge({ enabled }: { enabled: boolean }) {
  const { valueMnt } = useCart();
  const pathname = usePathname() ?? "/";
  const last = useRef<{ path: string; value: number } | null>(null);

  useEffect(() => {
    const reason = last.current && last.current.path === pathname ? "change" : "load";
    last.current = { path: pathname, value: valueMnt };
    if (!enabled) {
      report(valueMnt, pathname, reason, false);
      return;
    }
    return whenVoicolloReady((api) => {
      api.setContext({ cart_value: valueMnt });
      report(valueMnt, pathname, reason, true);
    });
  }, [enabled, pathname, valueMnt]);

  return null;
}
