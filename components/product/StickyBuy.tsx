"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * docs/02 §10.3: on desktop the buy box is sticky beside the gallery — but only while all of
 * it fits between the header and the bottom of the window, so no part of it is ever pinned
 * out of reach; and where the box reaches the launcher's corner, only while it also ends
 * above the 96 px widget lane (docs/02 §5).
 */
export function StickyBuy({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    // Measured only from the ResizeObserver and resize events, after the browser's own layout:
    // a read during hydration would force a whole-page layout. Phones never measure at all.
    const check = () => {
      if (!desktop.matches) {
        setFits(false);
        return;
      }
      const root = getComputedStyle(document.documentElement);
      const header = Number.parseFloat(root.getPropertyValue("--header-h")) || 72;
      const lane = Number.parseFloat(root.getPropertyValue("--lane")) || 96;
      const rect = el.getBoundingClientRect();
      const inLaneColumn =
        document.documentElement.dataset.widgetCorner === "left"
          ? rect.left < lane
          : rect.right > window.innerWidth - lane;
      // Stuck 20 px below the header; then 16 px of air, or the lane plus 8 px.
      const bottom = window.innerHeight - (inLaneColumn ? lane + 8 : 16);
      setFits(header + 20 + rect.height <= bottom);
    };
    const observer = new ResizeObserver(check);
    observer.observe(el);
    window.addEventListener("resize", check);
    desktop.addEventListener("change", check);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", check);
      desktop.removeEventListener("change", check);
    };
  }, []);

  return (
    <div ref={box} className="product-buy" data-sticky={fits ? "" : undefined}>
      {children}
    </div>
  );
}
