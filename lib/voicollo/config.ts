import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { DEFAULT_WIDGET_SRC } from "./widget-src";

/*
 * Whether and how the storefront embeds the widget (docs/03 §1.1). With no key the
 * layout renders nothing and /lab explains why. Stub mode loads the local
 * /voicollo-stub/widget.js, which mimics `window.Voicollo` and `voicollo:ready`.
 */

export type WidgetMode = "auto" | "stub" | "off";
export type WidgetCorner = "right" | "left";

/** `src` is the script a live widget loads (or would load), shown on /lab either way. */
export type WidgetPlan =
  | { render: true; mode: "live" | "stub"; src: string; key: string; apiUrl: string | null }
  | { render: false; reason: "no_key" | "bad_widget_url" | "off"; src: string; apiUrl: string | null };

export const STUB_WIDGET_SRC = "/voicollo-stub/widget.js";
export const STUB_WIDGET_KEY = "pk_stub_local";

export type WidgetUrlSource = "lab" | "env" | "default";

export async function widgetMode(): Promise<WidgetMode> {
  const value = (await labSetting(LAB_SETTING.widgetMode)) ?? (process.env.VOICOLLO_USE_STUB === "1" ? "stub" : "auto");
  return value === "stub" || value === "off" ? value : "auto";
}

export async function widgetCorner(): Promise<WidgetCorner> {
  return (await labSetting(LAB_SETTING.widgetCorner)) === "left" ? "left" : "right";
}

/**
 * The Public API's base, without `/public-api/v1`: the client adds that path (D-051),
 * so a base pasted with it (`https://…/public-api/v1`) is trimmed, not doubled (D-070).
 */
export function apiBase(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  return trimmed.replace(/\/public-api(?:\/v1)?$/i, "").replace(/\/+$/, "") || null;
}

export async function voicolloApiUrl(): Promise<string | null> {
  return apiBase((await labSetting(LAB_SETTING.voicolloApiUrl)) ?? process.env.VOICOLLO_API_URL);
}

/**
 * The widget script's address: /lab, then VOICOLLO_WIDGET_URL, then Voicollo's own.
 * Not `${VOICOLLO_API_URL}/widget.js` (D-070): the script and the Public API need not
 * share a host.
 */
export async function voicolloWidgetUrl(): Promise<{ url: string; source: WidgetUrlSource }> {
  const lab = (await labSetting(LAB_SETTING.voicolloWidgetUrl))?.trim();
  if (lab) return { url: lab, source: "lab" };
  const env = process.env.VOICOLLO_WIDGET_URL?.trim();
  if (env) return { url: env, source: "env" };
  return { url: DEFAULT_WIDGET_SRC, source: "default" };
}

/** An https:// address, or http:// on this machine (a local stand-in). */
export function isUsableUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname));
  } catch {
    return false;
  }
}

export async function widgetPlan(): Promise<WidgetPlan> {
  const [mode, apiUrl, widget] = await Promise.all([widgetMode(), voicolloApiUrl(), voicolloWidgetUrl()]);
  const src = widget.url;
  if (mode === "off") return { render: false, reason: "off", src, apiUrl };
  if (mode === "stub") return { render: true, mode: "stub", src: STUB_WIDGET_SRC, key: STUB_WIDGET_KEY, apiUrl };
  const key = (await labSetting(LAB_SETTING.voicolloWidgetKey)) ?? process.env.VOICOLLO_WIDGET_KEY?.trim();
  if (!key) return { render: false, reason: "no_key", src, apiUrl };
  if (!isUsableUrl(src)) return { render: false, reason: "bad_widget_url", src, apiUrl };
  return { render: true, mode: "live", src, key, apiUrl };
}
