import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createElementLibraryHandlers } from "../desktop/electron/services/element-library.mjs";
import { mediaPathFromUrl, mediaUrlFromPath } from "../desktop/electron/media-url.mjs";
import { calculateProjectDuration } from "../src/video-render/timeline.ts";

const root = await fs.mkdtemp(path.join(os.tmpdir(), "pixores-outro-"));
try {
  const input = path.join(root, "finished-outro.mp4");
  const bytes = Buffer.from("synthetic video bytes for local storage test");
  await fs.writeFile(input, bytes);
  const createLibrary = () => createElementLibraryHandlers({ app: { getPath: () => root } });
  let library = createLibrary();
  const saved = await library.save({ userKey: "fixture@example.test", item: {
    collection: "outro",
    kind: "media",
    name: "Closing card",
    layer: { assetKey: "clip", type: "media", mediaKind: "video", duration: 2, trimStart: 0.5, trimEnd: 2.5 },
    assets: [{ id: "clip", kind: "video", url: mediaUrlFromPath(input) }],
  } });
  assert.notEqual(mediaPathFromUrl(saved.item.assets[0].url), input);
  await fs.unlink(input);
  library = createLibrary(); // New process-style handler still loads the saved file.
  const { items } = await library.list("fixture@example.test");
  assert.equal(items[0].name, "Closing card");
  assert.equal(items[0].layer.trimStart, 0.5);
  assert.deepEqual(await fs.readFile(mediaPathFromUrl(items[0].assets[0].url)), bytes);
  assert.equal((await library.list("other@example.test")).items.length, 0);

  const projectAsset = path.join(root, "project-outro.mp4");
  const request = { userKey: "fixture@example.test", id: saved.item.id, title: "Joined Video" };
  await library.copyOutro(request, async (payload) => {
    assert.equal(payload.kind, "video");
    assert.equal(payload.title, request.title);
    await fs.copyFile(payload.sourcePath, projectAsset);
  });
  await library.remove(request);
  assert.deepEqual(await fs.readFile(projectAsset), bytes, "removing a template cannot remove the project's media");
  await assert.rejects(library.copyOutro(request, () => assert.fail("deleted template should not copy")), /no longer/);
  await assert.rejects(library.save({ userKey: request.userKey, item: {
    ...saved.item, assets: [{ id: "clip", kind: "video", url: mediaUrlFromPath(input) }],
  } }), /could not be copied/);

  const timeline = [{ start: 0, duration: 5 }, { start: 0, duration: 5.25 }];
  const outro = { start: calculateProjectDuration(timeline), duration: items[0].layer.duration };
  assert.equal(outro.start, 5.25);
  assert.equal(calculateProjectDuration([...timeline, outro]), 7.25);
  console.log("Studio outros: persistence, profile isolation, independent project copy, and timing passed.");
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
