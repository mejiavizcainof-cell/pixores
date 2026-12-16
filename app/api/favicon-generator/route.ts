import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import JSZip from "jszip";

// An ICO directory can contain complete PNG images. The sizes and offsets
// belong in the directory, not in the PNG headers alone.
function makeFaviconIco(images: readonly { size: number; png: Buffer }[]) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2); // ICO, not CUR
  header.writeUInt16LE(images.length, 4);

  let offset = header.length;
  images.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    header[entry] = size;
    header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });

  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "No file uploaded" },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();

    const image = sharp(Buffer.from(bytes)).rotate();

    const favicon16 = await image
      .clone()
      .resize(16, 16)
      .toColourspace("srgb")
      .ensureAlpha()
      .png()
      .toBuffer();

    const favicon32 = await image
      .clone()
      .resize(32, 32)
      .toColourspace("srgb")
      .ensureAlpha()
      .png()
      .toBuffer();

    const appleTouch = await image
      .clone()
      .resize(180, 180)
      .png()
      .toBuffer();

    const android192 = await image
      .clone()
      .resize(192, 192)
      .png()
      .toBuffer();

    const android512 = await image
      .clone()
      .resize(512, 512)
      .png()
      .toBuffer();

    const faviconIco = makeFaviconIco([
      { size: 16, png: favicon16 },
      { size: 32, png: favicon32 },
    ]);

    const manifest = {
      name: "Pixores",
      short_name: "Pixores",
      icons: [
        {
          src: "/android-chrome-192x192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/android-chrome-512x512.png",
          sizes: "512x512",
          type: "image/png",
        },
      ],
      theme_color: "#2563EB",
      background_color: "#ffffff",
      display: "standalone",
    };

    const zip = new JSZip();

    zip.file("favicon-16x16.png", favicon16);
    zip.file("favicon-32x32.png", favicon32);
    zip.file("favicon.ico", faviconIco);

    zip.file(
      "apple-touch-icon.png",
      appleTouch
    );

    zip.file(
      "android-chrome-192x192.png",
      android192
    );

    zip.file(
      "android-chrome-512x512.png",
      android512
    );

    zip.file(
      "site.webmanifest",
      JSON.stringify(manifest, null, 2)
    );

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
    });

    return new NextResponse(
      new Uint8Array(zipBuffer),
      {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition":
            'attachment; filename="pixores-favicon-pack.zip"',
        },
      }
    );
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "Generation failed" },
      { status: 500 }
    );
  }
}
