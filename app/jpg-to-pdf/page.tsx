"use client";

import { useState, type ChangeEvent } from "react";
import ImageUploader from "@/components/ImageUploader";
import ToolSeo from "@/components/ToolSeo";
import { downloadConvertedFile } from "@/lib/downloadConvertedFile";

import { JPG_PDF_MAX_FILES, JPG_PDF_MAX_BYTES } from "@/lib/jpgToPdfLimits";

export default function JpgToPdfPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    if (!selected.length) return;
    event.target.value = "";
    const message = selected.length > JPG_PDF_MAX_FILES
      ? "Choose up to 10 JPG images."
      : selected.some((file) => !/\.jpe?g$/i.test(file.name))
      ? "Choose JPG images only."
      : selected.reduce((sum, file) => sum + file.size, 0) > JPG_PDF_MAX_BYTES
      ? "The JPG images must be 4 MB or less combined."
      : "";
    setError(message);
    setFiles(message ? [] : selected);
  };

  const move = (index: number, target: number) => {
    setFiles((current) => {
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const convertImage = async () => {
    if (!files.length || busy) return;
    setBusy(true);
    const formData = new FormData();
    files.forEach((file) => formData.append("file", file));
    try {
      await downloadConvertedFile({ endpoint: "/api/jpg-to-pdf", formData, fallbackFileName: "converted.pdf" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-4xl mx-auto p-10">
      <h1
        style={{
          fontSize: "42px",
          fontWeight: "bold",
          marginBottom: "20px",
        }}
      >
        Convert JPG to PDF
      </h1>

      <p
        style={{
          color: "inherit",
          marginBottom: "30px",
          fontSize: "18px",
        }}
      >
        Combine up to 10 JPG images into one PDF, with one image per page.
        Maximum 4 MB combined and 25 megapixels per image.
      </p>

      <ImageUploader
        onChange={handleFileChange}
        title="Select JPG images"
        accept=".jpg,.jpeg,image/jpeg"
        formatsLabel="JPG and JPEG only"
        showCamera={false}
        multiple
      />

      {error && <p role="alert" className="mt-4">{error}</p>}
      {files.length > 0 && (
        <ol className="mt-4 list-decimal pl-6" aria-label="PDF page order">
          {files.map((file, index) => (
            <li key={index} className="mb-2 break-all">
              {file.name}{" "}
              <button type="button" className="px-2 underline disabled:no-underline disabled:opacity-50"
                aria-label={`Move page ${index + 1} up`} disabled={busy || index === 0} onClick={() => move(index, index - 1)}>Up</button>
              <button type="button" className="px-2 underline disabled:no-underline disabled:opacity-50"
                aria-label={`Move page ${index + 1} down`} disabled={busy || index === files.length - 1} onClick={() => move(index, index + 1)}>Down</button>
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        disabled={!files.length || busy}
        className="disabled:opacity-50"
        onClick={convertImage}
        style={{
          backgroundColor: "#2563EB",
          color: "#fff",
          border: "none",
          borderRadius: "8px",
          padding: "12px 24px",
          marginTop: "20px",
          cursor: "pointer",
          fontWeight: "bold",
        }}
      >
        {busy ? "Converting…" : "Convert to PDF"}
      </button>

      <ToolSeo
        tool="jpg-to-pdf"
        title="How to Convert JPG to PDF"
        description="
          Choose JPG images, arrange the page order, and click Convert to PDF.
          No software installation or registration
          required.
        "
        benefits={[
          "Convert JPG images to PDF",
          "Free online converter",
          "Fast PDF generation",
          "High-quality output",
          "No registration required",
          "Works on desktop and mobile",
          "One image per page",
        ]}
      />
    </main>
  );
}
