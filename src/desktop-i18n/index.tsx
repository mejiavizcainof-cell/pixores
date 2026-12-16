"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isPixoresDesktop } from "@/src/video-maker/adapters/runtime";
import { LOCALE_KEY, readLocale, saveLocale, type DesktopLocale } from "./locale";
import { spanish } from "./spanish";

let liveLocale: DesktopLocale | undefined;
const listeners = new Set<() => void>();
function snapshot() {
  if (!isPixoresDesktop()) return "web" as const;
  if (liveLocale) return liveLocale;
  try { return readLocale(window.localStorage); } catch { return "en" as const; }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== LOCALE_KEY && event.key !== null) return;
    liveLocale = undefined;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
function selectLocale(locale: DesktopLocale) {
  if (!isPixoresDesktop()) return;
  liveLocale = locale;
  try { saveLocale(window.localStorage, locale); } catch { /* keep the in-memory value */ }
  listeners.forEach((listener) => listener());
}
export function useDesktopLocale() {
  const mode = useSyncExternalStore(subscribe, snapshot, () => "web" as const);
  return {
    enabled: mode !== "web",
    locale: mode === "es" ? "es" as const : "en" as const,
    t: (english: string) => mode === "es" && Object.hasOwn(spanish, english) ? spanish[english] : english,
  };
}
export function DesktopLanguagePicker() {
  const { locale, enabled, t } = useDesktopLocale();
  useEffect(() => {
    if (!enabled) return;
    const previous = document.documentElement.lang;
    document.documentElement.lang = locale;
    return () => { document.documentElement.lang = previous; };
  }, [enabled, locale]);
  if (!enabled) return null;
  return <label style={{ position: "fixed", right: 12, bottom: 12, zIndex: 100, padding: "5px 9px", background: "#0f172a", color: "#fff", borderRadius: 8, fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
    {t("Language")}
    <select value={locale} onChange={(event) => selectLocale(event.target.value === "es" ? "es" : "en")} style={{ color: "#0f172a", background: "#fff", padding: "3px 4px", borderRadius: 4 }}>
      <option value="en" lang="en">English</option>
      <option value="es" lang="es">Español</option>
    </select>
  </label>;
}
