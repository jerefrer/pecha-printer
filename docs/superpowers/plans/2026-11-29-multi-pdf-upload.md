# Multi-PDF Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users upload several PDFs, ordered by name (natural sort) and reorderable, merged server-side before layout.

**Architecture:** The file input becomes `multiple`; a Stimulus controller owns the ordered list and writes it back into the input before submit. The controller merges the uploads with `pdfunite` through a `PdfMerger` service and stores the result as the existing `Pdf#file`, so regenerate/preview/download are untouched.

**Tech Stack:** Rails 8.1, CarrierWave, Stimulus (importmap), Tailwind v4, poppler `pdfunite`.

**Spec:** `docs/superpowers/specs/2026-11-29-multi-pdf-upload-design.md`

## Global Constraints

- PDFs only; no images.
- Natural sort by name: `Intl.Collator(undefined, { numeric: true, sensitivity: "base" })`.
- Server keeps the received order; it never re-sorts.
- Copy in English and French: dropzone "Drop one or more PDFs here" / "Glisse un ou plusieurs PDF ici".
- No new gem or JS dependency.

## Review Focus

- Single file upload must behave exactly as before (no merge, no `source_filenames`). Test in Task 2.
- A corrupt/non-PDF file among several: localized error flash, no record kept. Test in Task 2.
- Older records with no `source_filenames` still render the edit page. Covered by existing edit tests (column defaults to empty).
- Filenames with spaces or accents: merged file is named after the first file, sanitized by CarrierWave. Test in Task 1 (name kept).
- Dropping a non-PDF onto the dropzone is ignored client-side (manual check, Task 3).

---

### Task 1: PdfMerger service

**Files:**
- Create: `app/services/pdf_merger.rb`
- Create: `test/fixtures/files/single_page_a.pdf`, `single_page_b.pdf` (via `pdfseparate` from `sample.pdf`)
- Test: `test/services/pdf_merger_test.rb`

**Interfaces:**
- Produces: `PdfMerger.call(paths: Array<String>, output_path: String) -> String` (returns output_path); raises `PdfMerger::Error` with message starting `"pdfunite failed"`.

- [ ] Tests: `should merge pages in the given order when given several PDFs` (page count = sum, via `pdfinfo`; text of page 1 from `pdftotext` matches first input), `should raise when an input is not a PDF`.
- [ ] Run → fail; implement with `Open3.capture3("pdfunite", *paths, output_path)`; run → pass; commit.

### Task 2: Accept several files on create

**Files:**
- Create: `db/migrate/20261129000000_add_source_filenames_to_pdfs.rb` (`t.text :source_filenames`)
- Modify: `app/models/pdf.rb` (`serialize :source_filenames, coder: JSON, type: Array`)
- Modify: `app/controllers/pdfs_controller.rb` (permit `files: []`; on create, one file → `file`, several → merge in a tmp dir to `<first original filename>`, set `source_filenames`)
- Modify: `app/services/pdf_error_translator.rb` + locales (`pdf.errors.merge_failed`)
- Test: `test/integration/pdf_generation_test.rb`

**Interfaces:**
- Consumes: `PdfMerger.call`, `PdfMerger::Error`.
- Produces: form param `pdf[files][]`; `Pdf#source_filenames -> Array<String>`.

- [ ] Tests: `should merge every uploaded PDF in the submitted order when several files are uploaded` (stored file has 2 pages; `source_filenames == ["single_page_b.pdf", "single_page_a.pdf"]` when submitted b, a), `should keep a single upload unchanged when one file is sent through files[]`, `should show the merge error when one of the files is not a PDF`, existing tests switched to `files: [file]`.
- [ ] Run → fail; implement; run full suite → pass; commit.

### Task 3: File list UI

**Files:**
- Modify: `app/javascript/controllers/dropzone_controller.js` (list, natural sort, drag + up/down, remove, add more, two-sided warning)
- Modify: `app/views/pdfs/new.html.erb` (multiple input, list markup, warning slot, persisted chip "first + N others" with order)
- Modify: `app/assets/tailwind/application.css` (list row styles, dark-safe)
- Modify: `config/locales/en.yml`, `fr.yml`; `README.md` unchanged (pdfunite ships with poppler-utils)
- Test: integration assertion that the input has `multiple` and the edit page lists source names.

- [ ] Write view tests → fail → implement → pass.
- [ ] Manual browser check: drop 3 files, verify natural order, drag, up/down, remove, add, warning toggles with the checkbox, generate, result chip.
- [ ] Commit.
