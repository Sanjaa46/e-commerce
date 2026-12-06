"use client";

/*
 * The only place that talks to the widget (docs/03 §1.3). The page API is
 * `window.Voicollo`, ready after the `voicollo:ready` event.
 */

export type VoicolloApi = {
  setContext: (context: { cart_value: number } & Record<string, unknown>) => void;
  open: () => void;
  close?: () => void;
};

declare global {
  interface Window {
    Voicollo?: VoicolloApi;
  }
}

export function whenVoicolloReady(run: (api: VoicolloApi) => void): () => void {
  if (window.Voicollo) {
    run(window.Voicollo);
    return () => {};
  }
  const onReady = () => {
    if (window.Voicollo) run(window.Voicollo);
  };
  window.addEventListener("voicollo:ready", onReady, { once: true });
  return () => window.removeEventListener("voicollo:ready", onReady);
}

/** Site buttons («Стилисттэй зөвлөх», «Цаг захиалах», «Чатаар асуух») open the chat. */
export function openVoicollo() {
  whenVoicolloReady((api) => api.open());
}
