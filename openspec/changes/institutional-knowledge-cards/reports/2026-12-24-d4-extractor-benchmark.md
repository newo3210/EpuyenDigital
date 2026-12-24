# D4 extractor benchmark

Date: 2026-12-24
Change: `institutional-knowledge-cards`
Gate: tasks 1.1–1.4

## Corpus

Public files from the HCD Epuyén digesto Drive folder and the Chubut municipal tax page. No municipal form PDF was published on those sites. The municipal site `municipalidadepuyen.org` was suspended.

| Role | File | Pages | Text layer | Notes |
|---|---|---|---|---|
| Ordinance with annexes and amount tables | HCD `1406 - 2026.pdf` | 6 | Yes, Xerox/PDFsharp OCR layer | Articles, Anexo I/II, budget amounts |
| Resolution | HCD `R 17 - 2026 .pdf` | 2 | Yes, Xerox/PDFsharp OCR layer | `Art.` numbering and lettered clauses |
| Table-bearing ordinance | HCD `1417 - 2026 .pdf` | 54 | Yes, Xerox/PDFsharp OCR layer | Fee rubros with amounts |
| Fail-closed control | HCD `1388 - 2026.pdf` | 4 | No | Lexmark image-only scan |
| Fail-closed tarifaria | HCD/Chubut `Ordenanza 1387 - 2025.pdf` / Chubut tarifaria 2026 | 62 | No | Image-only scan of the tax ordinance |

The signed D4 set asked for digital files. The public Epuyén corpus that staff can download today is mostly scans. Later 2026 HCD files already carry a scanner OCR text layer. This change reads that text layer. It does not add archive OCR.

No public citizen form PDF was found. Table quality was scored on the annex and fee pages of the real ordinances above.

## Candidates

| Candidate | Runtime | Role in the benchmark |
|---|---|---|
| Current `(...) Tj` stub | Node worker today | Baseline |
| `pdftotext` | Poppler | Plain reading order |
| `pdftotext -layout` | Poppler | Layout-preserving text |
| `pypdf` | Python | Common PDF text extract |
| `pdfminer.six` | Python | Layout-aware extract; too slow on the 54-page file |
| PyMuPDF `text` | Python | Page text |
| `pdfjs-dist` with coordinate rows | Node | Portable worker candidate |

## Results on the in-scope files

Observed facts:

- The stub returned 0 characters on every real municipal PDF.
- Image-only `1388` and `1387` returned empty text from every candidate. That is the fail-closed case.
- `pypdf` recovered ordinance wording but emitted annex row numbers first and labels later. Table columns were not distinguishable.
- PyMuPDF recovered page text and page markers, but annex amounts and labels were not kept on the same reviewable row as consistently as Poppler layout.
- `pdfjs-dist` recovered pages, `VISTO`, and `ARTICULO`, but on `1406` page 2 the annex amounts and labels split across lines (`ANEXO` without `I` on the same review line; amounts detached from labels).
- `pdftotext -layout` kept annex labels on the left and amounts on the right, preserved `ANEXO I` / `ARTICULO`, and emitted form-feed page breaks.

Annex page excerpt from the winner, `1406 - 2026.pdf` page 2:

```text
ANEXO I
INGRESOS CORRIENTES
1           DE JURISDICCION MUNICIPAL         -   Corrientes                     709.986.998,44
    1       1. Impuestos                                                       $ 230.278.173,44
            Impuesto Inmobiliario                                                 $ 91.418.750,00
```

Fee page excerpt from the winner, `1417 - 2026.pdf`:

```text
Cabalgatas: Alquiler de caballos                                         1500
Excursiones Lacustre                                                      1500
Hotel                                                                    8250
```

OCR noise remains (`ORDENANZA IVO 1194/2019`, broken councillor names). The text is reviewable against the original page. The extractor does not invent missing text.

## D4 criteria

| Criterion | Winner `pdftotext -layout` |
|---|---|
| Reviewable text a staff member can compare with the original page | Pass on files that already have a text layer |
| Preserve article or section numbering when present | Pass (`ARTICULO`, `Art. N015`, `ANEXO I`) |
| Keep table columns distinguishable | Pass on annex and fee pages |
| Keep page references usable as card sources | Pass (form feed per page) |
| Fail closed when no text layer exists | Pass (empty extract, no invented text) |

## Decision

The extractor for this change is **Poppler `pdftotext -layout`**, called behind `extractKnowledgeBody`. The worker writes PDF bytes to a private temp file, reads UTF-8 layout text, and splits pages on form feeds.

Rejected for production use in this change:

- the `(...) Tj` stub, because real municipal PDFs yield no text
- `pypdf`, because annex tables collapse
- `pdfjs-dist` layout reconstruction, because annex columns were not stable enough on the Epuyén OCR layer
- adding a new OCR engine, because signed D3 keeps archive OCR out of this change

If `pdftotext` is missing or the PDF has no text layer, extraction fails closed. The original file stays. Manual transcription remains a separate source. A card whose required source cannot be reviewed cannot be published.

Mass card generation stays blocked until the walkthrough gates pass.
