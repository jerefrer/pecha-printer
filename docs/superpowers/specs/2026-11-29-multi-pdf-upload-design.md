# Multi-PDF Upload — Design

**Date:** 2026-11-29
**Status:** Approved (mockup reviewed, "ok go")

## Intent

Some pechas arrive as several PDFs (for example, one PDF per pecha page). Today the
user has to merge them in another tool before using Pecha Printer. Let them drop
several PDFs at once; the app merges them in a chosen order, then lays them out as usual.

Triggering case: three single-page PDFs that should end up stacked on one A4
landscape sheet (3 per sheet, two-sided unchecked).

## Goals

- Select or drop several PDFs at once.
- The list is sorted by name by default, using a natural sort (`page-2` before `page-10`).
- Reorder visually: drag handle, plus up/down buttons (keyboard and touch friendly).
- Remove a single file; add more files to the list.
- Warn when several files are selected while two-sided is checked, with a one-click "uncheck two-sided" button. Never uncheck it automatically.
- After generation, the file chip shows "first.pdf + N others" and the merge order.

## Non-goals

- Images (JPG/PNG). Deferred until someone needs them: requires a new server tool and page-size decisions.
- Reordering after upload. To change the order, the user starts over with the files.
- Per-file page counts in the list (see Decisions).

## Approaches

1. **Merge at upload, server side (chosen).** The browser sends the files in list order; the server merges them with `pdfunite` (poppler, already a requirement) into one PDF stored as the existing `file`. Regenerate, preview and download are unchanged.
2. Store each source file separately and merge on every generation. Allows reordering on the result page, but needs a new table and more moving parts for a rare need.
3. Merge in the browser with pdf-lib. No server change, but a new JS dependency and heavy for large files on phones.

User picked approach 1.

## Design

- **Form:** the file input becomes `multiple` (`pdf[files][]`). A Stimulus controller keeps the ordered list and writes it back into the input through `DataTransfer` before submit, so the multipart order is the list order. Without JS, files arrive in picker order.
- **Server:** `PdfMerger` service. One file: used as is. Several files: `pdfunite` into a temp file named after the first file, assigned to `Pdf#file`. A `pdfunite` failure surfaces as a localized flash error.
- **Model:** new `source_filenames` column (JSON-serialized text) recording the original names in merge order, used by the result chip. Empty for single uploads and for older records.
- **Output name:** follows the first file's name (existing `___FOR_PRINTING_ON_*` suffix logic).
- **Copy:** dropzone reads "Drop one or more PDFs here" / "Glisse un ou plusieurs PDF ici". English and French locales.

## Decisions

- **No page count per file** (builder's call, deviating from the mockup): counting pages client-side without a PDF library is unreliable for PDFs using compressed object streams, and the warning does not depend on it. The list shows the size, as the current chip does.
- Server does not re-sort: the client owns the order.
