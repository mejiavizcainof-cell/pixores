# Desktop localization

The Windows desktop renderer starts in English. Choose **English** or **Español** in the **Language / Idioma** selector (bottom right); the preference is stored in the desktop renderer's local profile. It survives normal relaunches on the persistent packaged editor origin. A different port/profile or clearing local storage resets it to English. No language preference is applied in a browser; the actual Electron preload bridge must be present, and a query parameter alone is not enough.

Coverage: account gate, start dashboard, project launch/open controls, selected project messages, and the editor's core menus, media and outro workflow, Audio Studio, export settings and progress. Some advanced effect panels, generated content, native OS dialogs and technical service errors remain untranslated. The public website stays in English. Do not represent this as a complete translation.

Use `const { t, locale, enabled } = useDesktopLocale()` in shared desktop/web renderer UI. Add exact English string keys and Spanish translations in `src/desktop-i18n/spanish.ts`. Keep dynamic data separate and do not translate identifiers, filenames, paths, or user text. Prefer localized templates over concatenating dynamic service messages in new code.

Release QA: launch the packaged app signed out, select Español, sign in, verify Nuevo proyecto, Archivo and Línea de tiempo, open/import a disposable project, close/reopen the app to verify persistence, then switch back to English. In a clean browser, inspect /video-maker and /audio-studio: English with no selector. Run `node --test scripts/test-desktop-locale.mjs` and TypeScript checking before packaging.
