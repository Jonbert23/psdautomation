import { useEffect, useSyncExternalStore } from "react";

/**
 * Light or dark look for everything outside Studio. The choice is kept on this computer; "system" follows Windows.
 * Studio always draws light (it is not part of the redesign), so the shell forces light while it is open.
 */
export type ThemeChoice = "light" | "dark" | "system";
const KEY = "shuzee-theme";
const listeners = new Set<() => void>();
const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

export function themeChoice(): ThemeChoice {
  const v = localStorage.getItem(KEY);
  return v === "dark" || v === "light" || v === "system" ? v : "light";
}

export function setThemeChoice(next: ThemeChoice) {
  localStorage.setItem(KEY, next);
  for (const l of listeners) l();
}

function effective(choice: ThemeChoice): "light" | "dark" {
  if (choice === "system") return media?.matches ? "dark" : "light";
  return choice;
}

function subscribe(l: () => void) {
  listeners.add(l);
  media?.addEventListener("change", l);
  return () => {
    listeners.delete(l);
    media?.removeEventListener("change", l);
  };
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, themeChoice);
}

/** Puts the theme on <html>. `forceLight` while Studio is open. */
export function useApplyTheme(forceLight: boolean) {
  const choice = useThemeChoice();
  const isDarkSystem = useSyncExternalStore(subscribe, () => Boolean(media?.matches));
  useEffect(() => {
    const theme = forceLight ? "light" : effective(choice);
    const html = document.documentElement;
    html.dataset.theme = theme;
    // Canva-style frame and pages; Studio keeps its own look.
    html.dataset.area = forceLight ? "studio" : "app";
    html.style.colorScheme = theme;
  }, [choice, forceLight, isDarkSystem]);
}
