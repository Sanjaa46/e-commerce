import { LAB_SETTING, labSetting } from "@/lib/lab/settings";

/*
 * Whether and how the storefront embeds the widget (docs/03 §1.1). With no key the
 * layout renders nothing and /lab explains why. Stub mode loads the local
 * /voicollo-stub/widget.js, which mimics `window.Voicollo` and `voicollo:ready`.
 */

export type WidgetMode = "auto" | "stub" | "off";
export type WidgetCorner = "right" | "left";

export type WidgetPlan =
  | { render: true; mode: "live" | "stub"; src: string; key: string; apiUrl: string | null }
  | { render: false; reason: "no_key" | "no_api_url" | "bad_api_url" | "off"; apiUrl: string | null };

export const STUB_WIDGET_SRC = "/voicollo-stub/widget.js";
export const STUB_WIDGET_KEY = "pk_stub_local";

export async function widgetMode(): Promise<WidgetMode> {
  const value = (await labSetting(LAB_SETTING.widgetMode)) ?? (process.env.VOICOLLO_USE_STUB === "1" ? "stub" : "auto");
  return value === "stub" || value === "off" ? value : "auto";
}

export async function widgetCorner(): Promise<WidgetCorner> {
  return (await labSetting(LAB_SETTING.widgetCorner)) === "left" ? "left" : "right";
}

export async function voicolloApiUrl(): Promise<string | null> {
  const raw = (await labSetting(LAB_SETTING.voicolloApiUrl)) ?? process.env.VOICOLLO_API_URL ?? "";
  return raw.trim().replace(/\/+$/, "") || null;
}

function isUsableApiUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname));
  } catch {
    return false;
  }
}

export async function widgetPlan(): Promise<WidgetPlan> {
  const mode = await widgetMode();
  const apiUrl = await voicolloApiUrl();
  if (mode === "off") return { render: false, reason: "off", apiUrl };
  if (mode === "stub") return { render: true, mode: "stub", src: STUB_WIDGET_SRC, key: STUB_WIDGET_KEY, apiUrl };
  const key = (await labSetting(LAB_SETTING.voicolloWidgetKey)) ?? process.env.VOICOLLO_WIDGET_KEY?.trim();
  if (!key) return { render: false, reason: "no_key", apiUrl };
  if (!apiUrl) return { render: false, reason: "no_api_url", apiUrl };
  if (!isUsableApiUrl(apiUrl)) return { render: false, reason: "bad_api_url", apiUrl };
  return { render: true, mode: "live", src: `${apiUrl}/widget.js`, key, apiUrl };
}
