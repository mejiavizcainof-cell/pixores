import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createDesktopAuthStorage } from "../desktop/electron/services/auth-storage.mjs";

const directory = await fs.mkdtemp(path.join(os.tmpdir(), "pixores-auth-resilience-"));
const target = path.join(directory, "pixores-auth-session.bin");
const key = "sb-pixores-auth-token";
const verifier = key + "-code-verifier";
const diagnostics = [];
let failWrite = false;
let failRead = false;
const options = {
  app: { getPath: () => directory },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString(value) {
      if (failWrite) { failWrite = false; throw new Error("simulated transient write"); }
      return Buffer.from("enc:" + Buffer.from(value).toString("base64"));
    },
    decryptString(value) {
      if (failRead) { failRead = false; throw new Error("simulated transient read"); }
      return Buffer.from(value.toString().slice(4), "base64").toString();
    },
  },
  onDiagnostic: ({ operation }) => diagnostics.push(operation),
};
try {
  const storage = createDesktopAuthStorage(options);
  await storage.setItem(key, "old");
  const original = await fs.readFile(target);
  failWrite = true;
  const rejected = assert.rejects(storage.setItem(key, "failed refresh"), /transient write/);
  const afterError = storage.getItem(key);
  await rejected;
  assert.equal(await afterError, "old");
  assert.deepEqual(await fs.readFile(target), original);
  await Promise.all([storage.setItem(key, "renewed"), storage.setItem(verifier, "test-verifier")]);
  assert.equal(await storage.getItem(key), "renewed");

  failRead = true;
  const beforeReadError = await fs.readFile(target);
  await assert.rejects(storage.setItem(key, "must not overwrite"), /transient read/);
  assert.deepEqual(await fs.readFile(target), beforeReadError);
  const reopened = createDesktopAuthStorage(options);
  assert.equal(await reopened.getItem(key), "renewed");
  assert.equal(await reopened.getItem(verifier), "test-verifier");

  await reopened.removeItem(key);
  assert.equal(await createDesktopAuthStorage(options).getItem(key), null);
  assert.equal(await storage.getItem(verifier), "test-verifier");
  assert.deepEqual(await fs.readdir(directory), ["pixores-auth-session.bin"]);
  assert.deepEqual(diagnostics, ["write", "read"]);
  console.log("PASS: transient read/write, preserved file, queue recovery, restart, logout.");
} finally {
  await fs.unlink(target).catch(() => {});
  await fs.rmdir(directory);
}
