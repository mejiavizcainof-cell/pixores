import { NextRequest, NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { JPG_PDF_MAX_BYTES, JPG_PDF_MAX_FILES, JPG_PDF_MAX_PIXELS_PER_IMAGE } from "@/lib/jpgToPdfLimits";

const badRequest = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const entries = form.getAll("file"); // The original single "file" request remains supported.
    if (!entries.length || entries.some((entry) => typeof entry === "string")) {
      return badRequest("Choose at least one JPG image.");
    }
    const files = entries as File[];
    if (files.length > JPG_PDF_MAX_FILES) return badRequest("Choose up to 10 JPG images.");
    if (files.reduce((sum, file) => sum + file.size, 0) > JPG_PDF_MAX_BYTES) {
      return badRequest("The JPG images must be 4 MB or less combined.", 413);
    }

    const pdf = await PDFDocument.create();
    for (const file of files) {
      let oriented: Buffer;
      try {
        const pipeline = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: JPG_PDF_MAX_PIXELS_PER_IMAGE });
        const metadata = await pipeline.metadata();
        if (metadata.format !== "jpeg") return badRequest("Choose JPG images only.");
        oriented = await pipeline.rotate().jpeg({ quality: 95 }).toBuffer();
      } catch {
        return badRequest("A JPG could not be read. Check that each image is valid and at most 25 megapixels.");
      }
      const image = await pdf.embedJpg(oriented);
      const { width, height } = image;
      pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
    }

    return new NextResponse(new Uint8Array(await pdf.save()), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="converted.pdf"',
      },
    });
  } catch (error) {
    console.error(error);
    return badRequest("PDF generation failed.", 500);
  }
}
