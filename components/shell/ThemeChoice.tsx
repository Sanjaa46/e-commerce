"use client";

import { useEffect, useState } from "react";
import { applyTheme, type ThemePreference } from "./ThemeToggle";
import { THEME_STORAGE_KEY } from "./theme-script";

function stored(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

/** Footer control: System · Day · Night. */
export function ThemeChoice({ labels }: { labels: { legend: string; system: string; light: string; dark: string } }) {
  const [value, setValue] = useState<ThemePreference | null>(null);
  useEffect(() => {
    setValue(stored());
    const sync = () => setValue(stored());
    window.addEventListener("tal-theme", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("tal-theme", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const options: ThemePreference[] = ["system", "light", "dark"];
  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{labels.legend}</legend>
      <span className="segmented-caption" aria-hidden="true">
        {labels.legend}
      </span>
      <div className="segmented-options">
        {options.map((option) => (
          <label key={option} className="segmented-option">
            <input
              type="radio"
              name="tal-theme"
              value={option}
              checked={value === option}
              onChange={() => {
                applyTheme(option);
                setValue(option);
              }}
            />
            <span>{labels[option]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
