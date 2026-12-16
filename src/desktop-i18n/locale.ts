export type DesktopLocale = "en" | "es";
export const LOCALE_KEY = "pixores:desktop:locale:v1";

export function readLocale(storage: Pick<Storage, "getItem">): DesktopLocale {
  try { return storage.getItem(LOCALE_KEY) === "es" ? "es" : "en"; }
  catch { return "en"; }
}

export function saveLocale(storage: Pick<Storage, "setItem">, locale: DesktopLocale) {
  try { storage.setItem(LOCALE_KEY, locale); }
  catch { /* A restricted profile can still use the in-memory preference. */ }
}
