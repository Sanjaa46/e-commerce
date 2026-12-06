"use client";

import { useEffect } from "react";

/**
 * docs/02 §2: the hero's horizon rule "becomes the header's bottom border once you
 * scroll". When the horizon passes under the sticky header, the header shows the rule.
 */
export function HorizonWatcher({ targetId }: { targetId: string }) {
  useEffect(() => {
    const root = document.documentElement;
    const target = document.getElementById(targetId);
    root.dataset.horizon = "home";
    if (!target || !("IntersectionObserver" in window)) return () => delete root.dataset.horizon;
    const header = document.querySelector<HTMLElement>(".site-header");
    const offset = header ? header.getBoundingClientRect().height : 72;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const passed = !entry.isIntersecting && entry.boundingClientRect.top < offset;
        root.dataset.horizon = passed ? "past" : "home";
      },
      { rootMargin: `-${Math.round(offset)}px 0px 0px 0px`, threshold: 0 },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
      delete root.dataset.horizon;
    };
  }, [targetId]);
  return null;
}
