"use client";

import { X } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** The size guide drawer, opened by any [data-size-guide-open] button on the page. */
export function SizeGuide({ title, closeLabel, children }: { title: string; closeLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-size-guide-open]");
      if (!target) return;
      opener.current = target;
      setOpen(true);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      opener.current?.focus();
    };
  }, [open]);

  return (
    <>
      {open ? <div className="drawer-scrim" aria-hidden="true" onClick={() => setOpen(false)} /> : null}
      <div
        ref={panel}
        className="side-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="size-guide-title"
        tabIndex={-1}
        hidden={!open}
      >
        <header className="cart-drawer-head">
          <h2 id="size-guide-title" className="t-h3">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={closeLabel}>
            <X size={22} weight="light" aria-hidden="true" />
          </button>
        </header>
        <div className="side-drawer-body">{children}</div>
      </div>
    </>
  );
}
