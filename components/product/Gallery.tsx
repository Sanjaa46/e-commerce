"use client";

import { MagnifyingGlassPlus, X } from "@phosphor-icons/react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

type Img = { path: string; alt: string };

/* Measured: 81vw on phones, 56vw on tablets; on desktop pictures 1 and 4 span both
   columns (54vw, 714 px from 1320 px up) and the rest take one (27vw, 351 px). */
const WIDE_SIZES = "(min-width: 1320px) 714px, (min-width: 1024px) 54vw, (min-width: 768px) 57vw, 82vw";
const NARROW_SIZES = "(min-width: 1320px) 351px, (min-width: 1024px) 27vw, (min-width: 768px) 57vw, 82vw";

/**
 * docs/02 §10.3: images stacked beside a sticky buy box on desktop; a swipeable
 * strip on phones. Each image opens a full-size view (zoom).
 */
export function Gallery({ images }: { images: Img[] }) {
  const t = useTranslations("product");
  const [zoom, setZoom] = useState<number | null>(null);
  const [current, setCurrent] = useState(0);
  const strip = useRef<HTMLUListElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onScroll = () => setCurrent(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (zoom === null) return;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoom(null);
      if (event.key === "ArrowRight") setZoom((z) => (z === null ? z : (z + 1) % images.length));
      if (event.key === "ArrowLeft") setZoom((z) => (z === null ? z : (z - 1 + images.length) % images.length));
      if (event.key === "Tab") {
        event.preventDefault();
        closeButton.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      opener.current?.focus();
    };
  }, [zoom, images.length]);

  return (
    <div className="gallery">
      <ul className="gallery-list" ref={strip} aria-label={t("gallery")}>
        {images.map((img, i) => (
          <li key={img.path} className={`gallery-item gallery-item-${i}`}>
            <button
              type="button"
              className="gallery-button"
              onClick={(event) => {
                opener.current = event.currentTarget;
                setZoom(i);
              }}
              aria-label={`${t("zoom")}: ${img.alt}`}
            >
              <span className="gallery-picture">
                <Image
                  src={img.path}
                  alt={img.alt}
                  fill
                  priority={i === 0}
                  fetchPriority={i === 0 ? "high" : undefined}
                  sizes={i === 0 || i === 3 ? WIDE_SIZES : NARROW_SIZES}
                  className="gallery-img"
                />
              </span>
              <span className="gallery-zoom-hint" aria-hidden="true">
                <MagnifyingGlassPlus size={18} weight="light" />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {images.length > 1 ? (
        <p className="gallery-dots" aria-hidden="true">
          {images.map((img, i) => (
            <span key={img.path} data-active={i === current ? "" : undefined} />
          ))}
        </p>
      ) : null}
      {zoom !== null ? (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={t("imageOf", { n: zoom + 1, total: images.length })}
          onClick={() => setZoom(null)}
        >
          <button
            ref={closeButton}
            type="button"
            className="icon-btn lightbox-close"
            onClick={() => setZoom(null)}
            aria-label={t("closeZoom")}
          >
            <X size={24} weight="light" aria-hidden="true" />
          </button>
          <div className="lightbox-frame" onClick={(event) => event.stopPropagation()}>
            <Image
              src={images[zoom]!.path}
              alt={images[zoom]!.alt}
              fill
              sizes="(min-width: 1024px) 80vh, 100vw"
              className="lightbox-img"
            />
          </div>
          <p className="lightbox-count">{t("imageOf", { n: zoom + 1, total: images.length })}</p>
        </div>
      ) : null}
    </div>
  );
}
