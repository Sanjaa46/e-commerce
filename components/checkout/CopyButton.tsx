"use client";

import { useEffect, useState } from "react";

/** ⧉ beside an account number or reference; needs JavaScript, so CSS hides it without. */
export function CopyButton({
  value,
  what,
  copy,
  copied,
}: {
  value: string;
  /** What is copied, for screen readers: «Данс». */
  what: string;
  copy: string;
  copied: string;
}) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => setDone(false), 2000);
    return () => window.clearTimeout(id);
  }, [done]);

  async function onClick() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
    } catch {
      setDone(false);
    }
  }

  return (
    <>
      <button type="button" className="copy-btn" onClick={onClick} data-copied={done || undefined}>
        <span aria-hidden="true">⧉</span> <span className="visually-hidden">{what} </span>
        {copy}
      </button>
      <span className="visually-hidden" role="status">
        {done ? `${what}: ${copied}` : ""}
      </span>
    </>
  );
}
