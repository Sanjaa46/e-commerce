"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/*
 * Watches a waiting payment: polls /api/pay/[number]/status every few seconds while
 * the tab is visible and moves on (to `go`) once its state changes — the QPay code
 * paid from /lab, a card the bank released, a receipt confirmed. «Төлбөр шалгах»
 * checks at once; without JavaScript it is a link that reloads the page, which
 * redirects by itself. With `expiresInMs` it also counts the QPay code down.
 */

const POLL_MS = 3000;
const GIVE_UP_MS = 30 * 60_000;

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function PayWatch({
  statusUrl,
  initial,
  go,
  checkHref,
  expiresInMs,
  labels,
}: {
  statusUrl: string;
  /** The state the page was rendered in; any other state means it is out of date. */
  initial: string;
  go: string;
  checkHref: string;
  expiresInMs?: number | null;
  labels: { check: string; checking: string; notYet: string; error: string; timeLeft?: string };
}) {
  const [left, setLeft] = useState<number | null>(expiresInMs ?? null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false);

  async function poll(manual: boolean): Promise<void> {
    if (leaving.current) return;
    try {
      const response = await fetch(statusUrl, { headers: { accept: "application/json" }, cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { state?: string };
      if (body.state && body.state !== initial) {
        leaving.current = true;
        window.location.assign(go);
        return;
      }
      if (manual) setMessage(labels.notYet);
    } catch {
      if (manual) setMessage(labels.error);
    }
  }

  useEffect(() => {
    const started = performance.now();
    const poller = window.setInterval(() => {
      if (performance.now() - started > GIVE_UP_MS) window.clearInterval(poller);
      else if (document.visibilityState === "visible") void poll(false);
    }, POLL_MS);
    let ticker = 0;
    if (expiresInMs != null) {
      ticker = window.setInterval(() => {
        const remaining = expiresInMs - (performance.now() - started);
        setLeft(remaining);
        // A moment past zero, the server agrees the code has expired: show that state.
        if (remaining <= -1500 && !leaving.current) {
          leaving.current = true;
          window.clearInterval(ticker);
          window.location.reload();
        }
      }, 250);
    }
    return () => {
      window.clearInterval(poller);
      if (ticker) window.clearInterval(ticker);
    };
    // The page re-renders from the server on every change; these props never change in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onCheck(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(labels.checking);
    void poll(true).finally(() => setBusy(false));
  }

  return (
    <div className="pay-watch">
      {left !== null && labels.timeLeft ? (
        <p className="pay-timer">
          <span>{labels.timeLeft}</span>
          <time role="timer" className="pay-clock" dateTime={`PT${Math.max(0, Math.ceil(left / 1000))}S`}>
            {clock(left)}
          </time>
        </p>
      ) : null}
      <a href={checkHref} className="btn btn-line" onClick={onCheck} aria-disabled={busy || undefined}>
        {labels.check}
      </a>
      <p className="pay-watch-msg" role="status">
        {message}
      </p>
    </div>
  );
}
