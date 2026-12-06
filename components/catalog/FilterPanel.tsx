"use client";

import { Faders, X } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const DESKTOP = "(min-width: 1024px)";

/**
 * The filter form: a rail on desktop that applies as you tick, a bottom sheet on
 * phones behind «Шүүх (n)» that applies on «Үр дүнг харах». Plain GET without JS.
 */
export function FilterPanel({
  id,
  action,
  children,
  labels,
}: {
  id: string;
  action: string;
  children: ReactNode;
  labels: { open: string; title: string; close: string; apply: string };
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const apply = useCallback(() => {
    if (!form.current) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form.current)) if (value) params.append(key, String(value));
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${action}?${query}` : action, { scroll: false });
  }, [action, router]);

  const close = useCallback(() => {
    setOpen(false);
    opener.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button, input, select, a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>("button, input, select, a")].filter(
        (el) => !el.hasAttribute("disabled"),
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={opener}
        type="button"
        className="btn btn-line btn-sm filter-open"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen(true)}
      >
        <Faders size={18} weight="light" aria-hidden="true" />
        {labels.open}
      </button>
      {open ? <div className="filter-scrim" aria-hidden="true" onClick={close} /> : null}
      <div
        ref={panel}
        id={`${id}-panel`}
        className="filter-panel"
        data-open={open ? "" : undefined}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={labels.title}
      >
        <div className="filter-sheet-head">
          <p className="filter-sheet-title">{labels.title}</p>
          <button type="button" className="icon-btn" onClick={close} aria-label={labels.close}>
            <X size={20} weight="light" aria-hidden="true" />
          </button>
        </div>
        <form
          ref={form}
          id={id}
          method="get"
          action={action}
          className="filter-form"
          onChange={() => {
            if (window.matchMedia(DESKTOP).matches) apply();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            apply();
            if (open) close();
          }}
        >
          {children}
          <div className="filter-actions">
            <button type="submit" className="btn btn-ink btn-block">
              {labels.apply}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
