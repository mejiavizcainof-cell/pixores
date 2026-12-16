import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";

function load(path, dependencies = {}) {
  const content = readFileSync(new URL(path, import.meta.url), "utf8");
  const output = ts.transpileModule(content, {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  function require(id) { assert.ok(id in dependencies, `Unexpected dependency ${id}`); return dependencies[id]; }
  const window = dependencies.window;
  vm.runInNewContext(output, { exports, require, window });
  return exports;
}

const { LOCALE_KEY, readLocale, saveLocale } = load("../src/desktop-i18n/locale.ts");
const { spanish } = load("../src/desktop-i18n/spanish.ts");

test("English is default; Spanish persists; invalid and unavailable storage fail safely", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readLocale(storage), "en");
  saveLocale(storage, "es");
  assert.equal(readLocale(storage), "es");
  saveLocale(storage, "en");
  assert.equal(readLocale(storage), "en");
  values.set(LOCALE_KEY, "fr");
  assert.equal(readLocale(storage), "en");
  assert.equal(readLocale({ getItem() { throw Error("blocked"); } }), "en");
  assert.doesNotThrow(() => saveLocale({ setItem() { throw Error("blocked"); } }, "es"));
});

test("the real login/dashboard/editor entry source has translations and public web stays English", () => {
  function hook(desktop, saved) {
    return load("../src/desktop-i18n/index.tsx", {
      "react/jsx-runtime": {},
      react: { useSyncExternalStore: (_subscribe, snapshot) => snapshot() },
      "@/src/video-maker/adapters/runtime": { isPixoresDesktop: () => desktop },
      "./locale": { LOCALE_KEY, readLocale, saveLocale },
      "./spanish": { spanish },
      window: { localStorage: { getItem: () => saved } },
    }).useDesktopLocale();
  }
  const web = hook(false, "es"), spanishDesktop = hook(true, "es");
  assert.equal(web.enabled, false);
  assert.equal(web.t("Welcome back"), "Welcome back");
  assert.equal(hook(true, null).locale, "en");
  assert.equal(spanishDesktop.t("Welcome back"), "Te damos la bienvenida");
  assert.equal(spanishDesktop.t("New project"), "Nuevo proyecto");
  assert.equal(spanishDesktop.t("Unknown message"), "Unknown message");
  for (const path of ["../components/DesktopAuthGate.tsx", "../app/video-maker/start/page.tsx", "../components/VideoMaker.tsx"]) {
    const src = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.ok(src.includes("useDesktopLocale"));
    for (const [, key] of src.matchAll(/\bt\("([^"]+)"\)/g)) assert.ok(spanish[key], `Missing: ${key}`);
  }
});
