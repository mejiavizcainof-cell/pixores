"""Browser regression for Word -> PDF and PDF -> Word.

Requirements: python-docx, Pillow, Playwright with Chromium, Poppler
(pdftotext, pdftoppm). Start Pixores, then run:
  python scripts/test-document-converter.py http://localhost:3000/document-converter
Set PIXORES_TEST_CHROMIUM to a custom executable if needed.
Only synthetic documents are used.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from docx import Document
from docx.shared import Inches
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/document-converter"
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
    root = Path(tmp)
    # Simple file which previously downloaded as entirely blank.
    simple = Document()
    simple.add_paragraph("Pixores DOCX to PDF regression marker.")
    simple.save(root / "simple.docx")
    # Exercise longer text, a list, a table and a picture.
    graphic = Image.new("RGB", (300, 180), "#1e40af")
    ImageDraw.Draw(graphic).rectangle((20, 20, 280, 160), fill="#fbbf24")
    graphic.save(root / "graphic.png")
    complex_doc = Document()
    complex_doc.add_heading("Pixores regression project", 1)
    complex_doc.add_paragraph("List marker", style="List Bullet")
    table = complex_doc.add_table(rows=1, cols=2)
    table.cell(0, 0).text = "Table marker"
    table.cell(0, 1).text = "Value marker"
    complex_doc.add_picture(str(root / "graphic.png"), width=Inches(3))
    for i in range(1, 61):
        complex_doc.add_paragraph(f"Paragraph {i:02d} with content to verify.")
    complex_doc.add_paragraph("Final document marker.")
    complex_doc.save(root / "long.docx")

    browser = playwright.chromium.launch(
        executable_path=os.getenv("PIXORES_TEST_CHROMIUM"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(accept_downloads=True)
    page.goto(url, wait_until="domcontentloaded")
    for name, markers in [
        ("simple", ["Pixores DOCX to PDF regression marker."]),
        ("long", ["Pixores regression project", "List marker", "Table marker",
                  "Value marker", "Paragraph 60", "Final document marker."]),
    ]:
        page.locator('input[type="file"]').set_input_files(str(root / f"{name}.docx"))
        with page.expect_download(timeout=60000) as result:
            page.get_by_role("button", name="Convert to PDF").click()
        pdf = root / f"{name}.pdf"
        result.value.save_as(pdf)
        text = subprocess.check_output(["pdftotext", str(pdf), "-"], text=True)
        for marker in markers:
            assert marker in text, f"{name}: missing text {marker!r}"
        subprocess.run(["pdftoppm", "-r", "72", "-png", str(pdf), str(root / name)],
                       check=True)
        rendered = list(root.glob(f"{name}-*.png"))
        assert rendered and all(Image.open(p).convert("L").getextrema()[0] < 220
                                for p in rendered), f"{name}: blank rendered page"
        if name == "long":
            assert len(rendered) > 1, "Long document did not paginate"
        page.get_by_role("button", name="Remove selected file").click()

    page.get_by_role("tab", name="PDF to Word").click()
    page.locator('input[type="file"]').set_input_files(str(root / "simple.pdf"))
    with page.expect_download(timeout=60000) as result:
        page.get_by_role("button", name="Convert to Word").click()
    result.value.save_as(root / "roundtrip.docx")
    body = "\n".join(p.text for p in Document(root / "roundtrip.docx").paragraphs)
    assert "Pixores DOCX to PDF regression marker." in body, "Reverse conversion lost text"
    browser.close()
print("PASS: Word to PDF text, visible pages, pagination, and PDF to Word round trip")
