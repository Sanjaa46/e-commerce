"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { THEME_STORAGE_KEY } from "./theme-script";

export type ThemePreference = "system" | "light" | "dark";

function systemIsDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Apply and remember a theme; "system" follows the operating system again. */
export function applyTheme(preference: ThemePreference) {
  const root = document.documentElement;
  if (preference === "system") {
    root.removeAttribute("data-theme");
    try {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {}
  } else {
    root.setAttribute("data-theme", preference);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {}
  }
  window.dispatchEvent(new CustomEvent("tal-theme", { detail: preference }));
}

export function currentlyDark() {
  const explicit = document.documentElement.getAttribute("data-theme");
  return explicit === "dark" || (explicit !== "light" && systemIsDark());
}

type Labels = { toDark: string; toLight: string; toDarkLabel: string; toLightLabel: string };

/**
 * Header toggle. Both labels are rendered and CSS shows the right one, so the
 * server-rendered button is already correct before hydration.
 */
export function ThemeToggle({ labels }: { labels: Labels }) {
  return (
    <button
      type="button"
      className="shell-tool theme-toggle"
      onClick={() => applyTheme(currentlyDark() ? "light" : "dark")}
    >
      <span className="when-day" title={labels.toDarkLabel}>
        <Moon size={18} weight="light" aria-hidden="true" />
        <span className="shell-tool-text">{labels.toDark}</span>
      </span>
      <span className="when-night" title={labels.toLightLabel}>
        <Sun size={18} weight="light" aria-hidden="true" />
        <span className="shell-tool-text">{labels.toLight}</span>
      </span>
    </button>
  );
}
