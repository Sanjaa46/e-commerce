"use client";

import { ShoppingBagOpen } from "@phosphor-icons/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCart } from "@/components/cart/CartContext";

/**
 * The header bag: opens the drawer; a plain link to /cart without JavaScript.
 * Its name comes from its content — «Сагс 2 бараа» — so the visible words are
 * always part of it (WCAG 2.5.3).
 */
export function BagLink({ href }: { href: string }) {
  const t = useTranslations("shell");
  const { count, setOpen } = useCart();
  return (
    <Link
      href={href}
      className="shell-icon bag-link"
      aria-haspopup="dialog"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        setOpen(true);
      }}
    >
      <ShoppingBagOpen size={22} weight="light" aria-hidden="true" />
      <span className="bag-label">{t("bag")}</span>
      {count > 0 ? <span className="bag-count">{count}</span> : null}
      <span className="visually-hidden"> {count > 0 ? t("bagUnit", { count }) : t("bagEmpty")}</span>
    </Link>
  );
}
