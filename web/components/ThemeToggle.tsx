"use client";

import { useSyncExternalStore } from "react";
import Icon from "./Icon";
import { THEME_KEY, type Theme } from "@/lib/theme";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const readTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // depolama kapalıysa yalnızca bu oturumda geçerli olur
  }
}

type Props = {
  className?: string;
  labelClassName?: string;
};

export default function ThemeToggle({ className = "btn", labelClassName }: Props) {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light");
  const dark = theme === "dark";
  const label = dark ? "Gündüz modu" : "Gece modu";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={className}
    >
      <Icon name={dark ? "sun" : "moon"} />
      <span className={labelClassName}>{label}</span>
    </button>
  );
}
