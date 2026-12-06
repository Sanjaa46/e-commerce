"use client";

import { List, X } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { href: string; label: string };

/** Phone and tablet navigation: a disclosure panel under the header. */
export function MobileMenu({
  items,
  extra,
  labels,
}: {
  items: Item[];
  extra: Item[];
  labels: { open: string; close: string; nav: string };
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="mobile-menu">
      <button
        ref={button}
        type="button"
        className="shell-icon"
        aria-expanded={open}
        aria-controls="mobile-menu-panel"
        aria-label={open ? labels.close : labels.open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? (
          <X size={22} weight="light" aria-hidden="true" />
        ) : (
          <List size={22} weight="light" aria-hidden="true" />
        )}
      </button>
      <nav id="mobile-menu-panel" className="mobile-menu-panel" aria-label={labels.nav} hidden={!open}>
        <ul>
          {items.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="mobile-menu-link">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <ul className="mobile-menu-extra">
          {extra.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="link-quiet">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
