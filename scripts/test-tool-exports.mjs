import assert from "node:assert/strict";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

const origin = process.env.PIX_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const makeImage = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: "#156582" } });
const post = (path, form) => fetch(new URL(path, origin), { method: "POST", body: form });
const append = (form, bytes, type, filename) =>
  form.append("file", new Blob([bytes], { type }), filename);

const favForm = new FormData();
append(favForm, await makeImage(78, 76).png().toBuffer(), "image/png", "icon.png");
const favResponse = await post("/api/favicon-generator", favForm);
assert.equal(favResponse.status, 200);
assert.match(favResponse.headers.get("content-disposition"), /pixores-favicon-pack\.zip/);
const zip = await JSZip.loadAsync(await favResponse.arrayBuffer());
const assets = [
  ["favicon-16x16.png", 16],
  ["favicon-32x32.png", 32],
  ["apple-touch-icon.png", 180],
  ["android-chrome-192x192.png", 192],
  ["android-chrome-512x512.png", 512],
];
assert.equal(Object.keys(zip.files).length, 7);
for (const [name, size] of assets) {
  const info = await sharp(await zip.file(name).async("nodebuffer")).metadata();
  assert.deepEqual([info.format, info.width, info.height], ["png", size, size]);
}
assert.equal(JSON.parse(await zip.file("site.webmanifest").async("string")).icons.length, 2);
const ico = await zip.file("favicon.ico").async("nodebuffer");
assert.equal(ico.subarray(0, 6).toString("hex"), "000001000200");
let nextOffset = 38;
for (const [i, size] of [16, 32].entries()) {
  const start = 6 + i * 16;
  assert.deepEqual([ico[start], ico[start + 1]], [size, size]);
  assert.equal(ico.readUInt16LE(start + 6), 32);
  const sizeBytes = ico.readUInt32LE(start + 8);
  const offset = ico.readUInt32LE(start + 12);
  assert.equal(offset, nextOffset);
  const png = ico.subarray(offset, offset + sizeBytes);
  const info = await sharp(png).metadata();
  assert.deepEqual([info.format, info.width, info.height, info.channels], ["png", size, size, 4]);
  assert.deepEqual(png, await zip.file(`favicon-${size}x${size}.png`).async("nodebuffer"));
  nextOffset += sizeBytes;
}
assert.equal(nextOffset, ico.length);
console.log("Favicon ZIP: 7 assets, valid ICO with 16×16 and 32×32 entries");

const jpg1 = await makeImage(31, 69).jpeg().toBuffer();
const jpg2 = await makeImage(73, 21).jpeg().toBuffer();
const pdfSizes = async (form) => {
  const response = await post("/api/jpg-to-pdf", form);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/pdf/);
  const pdf = await PDFDocument.load(await response.arrayBuffer());
  return pdf.getPages().map((page) => [page.getWidth(), page.getHeight()]);
};

const single = new FormData();
append(single, jpg2, "image/jpeg", "image2.jpg");
assert.deepEqual(await pdfSizes(single), [[73, 21]]);
const multiple = new FormData();
append(multiple, jpg1, "image/jpeg", "image1.jpg");
append(multiple, jpg2, "image/jpeg", "image2.jpg");
assert.deepEqual(await pdfSizes(multiple), [[31, 69], [73, 21]]);
const invalid = new FormData();
append(invalid, await makeImage(12, 12).png().toBuffer(), "image/jpeg", "renamed.jpg");
assert.equal((await post("/api/jpg-to-pdf", invalid)).status, 400);
console.log("JPG to PDF: single and ordered two-page output, wrong format rejected");
