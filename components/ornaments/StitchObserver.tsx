"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Sews each `.stitch[data-sew]` when it scrolls into view (docs/02 §6). */
export function StitchObserver() {
  const pathname = usePathname();
  useEffect(() => {
    const pending = Array.from(document.querySelectorAll<SVGElement>(".stitch[data-sew]:not(.is-sewn)"));
    if (!("IntersectionObserver" in window)) {
      pending.forEach((el) => el.classList.add("is-sewn"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-sewn");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    pending.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pathname]);
  return null;
}
