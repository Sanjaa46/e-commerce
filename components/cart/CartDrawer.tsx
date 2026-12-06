"use client";

import { X } from "@phosphor-icons/react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CartContents } from "./CartContents";
import { useCart } from "./CartContext";

const STITCH = "M5 2 C 3.6 22, 6.4 42, 4.8 62 S 3.4 102, 5.6 122 S 6.2 152, 4.6 166";

/**
 * The cart drawer (docs/02 §10.4): slides in from the right on a soft spring, traps
 * focus, returns it on close, and carries the stitch along its open edge.
 */
export function CartDrawer({ locale }: { locale: string }) {
  const t = useTranslations("cart");
  const cart = useCart();
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const pathname = usePathname();
  const { open, setOpen } = cart;

  useEffect(() => setOpen(false), [pathname, setOpen]);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key !== "Tab" || !panel.current) return;
      const items = [
        ...panel.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input, select, [tabindex='0']",
        ),
      ].filter((el) => el.offsetParent !== null && el.getAttribute("tabindex") !== "-1");
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      returnTo.current?.focus?.();
    };
  }, [open, setOpen]);

  return (
    <>
      <p className="visually-hidden" aria-live="polite">
        {cart.notice}
      </p>
      {open ? <div className="drawer-scrim" aria-hidden="true" onClick={() => setOpen(false)} /> : null}
      <div
        ref={panel}
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        tabIndex={-1}
        hidden={!open}
        data-open={open ? "" : undefined}
      >
        <svg
          className="drawer-stitch"
          viewBox="0 0 10 168"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d={STITCH}
            stroke="currentColor"
            strokeWidth="1.6"
            fill="none"
            strokeDasharray="6 5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <header className="cart-drawer-head">
          <h2 id="cart-drawer-title" className="t-h3">
            {t("title")} <span className="lab-muted cart-drawer-count">{t("count", { count: cart.count })}</span>
          </h2>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={t("close")}>
            <X size={22} weight="light" aria-hidden="true" />
          </button>
        </header>
        <div className="cart-drawer-body">{open ? <CartContents locale={locale} variant="drawer" /> : null}</div>
      </div>
    </>
  );
}
