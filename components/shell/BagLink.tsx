"use client";

import { ShoppingBagOpen } from "@phosphor-icons/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCart } from "@/components/cart/CartContext";

export function BagLink({ href }: { href: string }) {
  const t = useTranslations("shell");
  const { count } = useCart();
  return (
    <Link href={href} className="shell-icon bag-link" aria-label={t("bagCount", { count })}>
      <ShoppingBagOpen size={22} weight="light" aria-hidden="true" />
      <span className="bag-label" aria-hidden="true">
        {t("bag")}
      </span>
      <span className="bag-count" aria-hidden="true" data-empty={count === 0 ? "" : undefined}>
        {count}
      </span>
    </Link>
  );
}
