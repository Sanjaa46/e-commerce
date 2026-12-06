"use client";

import { Heart } from "@phosphor-icons/react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

/**
 * ♡ on the product page. Logged out it is a link to /login that comes back here;
 * logged in it toggles through /api/account/wishlist (a plain form without JavaScript).
 */
export function WishlistButton({
  productId,
  initial,
  back,
  loginHref,
}: {
  productId: number;
  initial: boolean | null;
  back: string;
  loginHref: string;
}) {
  const t = useTranslations("product.wishlist");
  const [saved, setSaved] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);

  if (initial === null) {
    return (
      <a href={loginHref} className="icon-btn wishlist-btn" aria-label={t("add")} title={t("loginFirst")}>
        <Heart size={22} weight="light" aria-hidden="true" />
      </a>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/account/wishlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId, action: saved ? "remove" : "add" }),
      });
      const result = (await response.json().catch(() => null)) as { saved?: boolean } | null;
      if (response.ok && typeof result?.saved === "boolean") setSaved(result.saved);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action="/api/account/wishlist" method="post" onSubmit={onSubmit} className="wishlist-form">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="action" value="toggle" />
      <input type="hidden" name="back" value={back} />
      <button
        type="submit"
        className="icon-btn wishlist-btn"
        aria-pressed={saved}
        aria-label={t("add")}
        title={saved ? t("saved") : t("add")}
        data-saved={saved ? "" : undefined}
        disabled={busy}
      >
        <Heart size={22} weight={saved ? "fill" : "light"} aria-hidden="true" />
      </button>
      <span className="visually-hidden" role="status">
        {saved ? t("saved") : ""}
      </span>
    </form>
  );
}
