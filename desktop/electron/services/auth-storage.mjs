import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const AUTH_FILE_NAME = "pixores-auth-session.bin";
const PLAIN_TEXT_PREFIX = "plain:";

function assertAuthStorageKey(value) {
  const key = String(value || "");
  if (!/^sb-[a-z0-9-]+-auth-token(?:-code-verifier|-user)?$/i.test(key)) {
    throw new Error("Invalid Pixores authentication storage key.");
  }
  return key;
}

export function createDesktopAuthStorage({ app, safeStorage, onDiagnostic }) {
  const filePath = path.join(app.getPath("userData"), AUTH_FILE_NAME);
  let queue = Promise.resolve();

  function reportDiagnostic(operation, error) {
    onDiagnostic?.({
      operation,
      code: typeof error?.code === "string" ? error.code : "UNKNOWN",
      message: error instanceof Error ? error.message : String(error || "Unknown authentication storage error"),
    });
  }

  async function readStore() {
    let contents;
    try {
      contents = await fs.readFile(filePath);
    } catch (error) {
      if (error?.code === "ENOENT") return { store: {}, legacy: false };
      reportDiagnostic("read", error);
      throw error;
    }
    try {
      const text = contents.toString("utf8");
      const legacy = text.startsWith(PLAIN_TEXT_PREFIX);
      if (legacy && !safeStorage.isEncryptionAvailable()) {
        throw new Error("Secure Windows credential encryption is unavailable.");
      }
      const json = legacy ? text.slice(PLAIN_TEXT_PREFIX.length) : safeStorage.decryptString(contents);
      const store = JSON.parse(json);
      if (!store || typeof store !== "object" || Array.isArray(store)) {
        throw new Error("Invalid authentication storage format.");
      }
      return { store, legacy };
    } catch (error) {
      reportDiagnostic("read", error);
      throw error;
    }
  }

  async function writeStore(store) {
    const directory = path.dirname(filePath);
    const tempPath = path.join(directory, AUTH_FILE_NAME + "." + randomUUID() + ".tmp");
    let staged = false;
    try {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error("Secure Windows credential encryption is unavailable. Pixores will not persist the account session.");
      }
      await fs.mkdir(directory, { recursive: true });
      const contents = safeStorage.encryptString(JSON.stringify(store));
      const file = await fs.open(tempPath, "wx", 0o600);
      staged = true;
      try {
        await file.writeFile(contents);
        await file.sync();
      } finally {
        await file.close();
      }
      await fs.rename(tempPath, filePath);
      staged = false;
    } catch (error) {
      reportDiagnostic("write", error);
      throw error;
    } finally {
      if (staged) await fs.unlink(tempPath).catch(() => {});
    }
  }

  function serialize(operation) {
    const result = queue.then(operation);
    // Return the actual failure to its caller, but do not poison later reads or writes.
    queue = result.catch(() => {});
    return result;
  }

  function updateStore(update) {
    return serialize(async () => {
      // A failed read is not an empty store: preserve the last encrypted copy.
      const { store } = await readStore();
      await writeStore(update(store));
    });
  }

  return {
    async getItem(rawKey) {
      const key = assertAuthStorageKey(rawKey);
      return serialize(async () => {
        try {
          const { store, legacy } = await readStore();
          if (legacy) await writeStore(store);
          return Object.prototype.hasOwnProperty.call(store, key) && typeof store[key] === "string" ? store[key] : null;
        } catch {
          return null;
        }
      });
    },

    async setItem(rawKey, rawValue) {
      const key = assertAuthStorageKey(rawKey);
      const value = String(rawValue || "");
      await updateStore((store) => ({ ...store, [key]: value }));
      return { ok: true };
    },

    async removeItem(rawKey) {
      const key = assertAuthStorageKey(rawKey);
      await updateStore((store) => {
        const nextStore = { ...store };
        delete nextStore[key];
        return nextStore;
      });
      return { ok: true };
    },
  };
}
