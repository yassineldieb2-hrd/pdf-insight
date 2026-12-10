# UI integration contract

The visual layer is `src/App.tsx`, `src/components/` and `src/styles.css`. Replace them freely. Do not change `src/hooks`, `src/lib`, `src/api`, `shared/` or `backend/`.

## Hooks

### `useAnalysis()`

| Field         | Type                                                                                                                      | Notes                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `status`      | `'empty' \| 'selected' \| 'extracting' \| 'ocr' \| 'analyzing' \| 'validating' \| 'completed' \| 'failed' \| 'cancelled'` | single source of truth                                      |
| `file`        | `{ name, size, pages } \| null`                                                                                           | size in bytes                                               |
| `doc`         | `PdfDocument \| null`                                                                                                     | pass to the viewer; `null` for results from history         |
| `result`      | `AnalysisResult \| null`                                                                                                  |                                                             |
| `error`       | `{ code, message } \| null`                                                                                               | Polish message, ready to show                               |
| `ocrProgress` | `{ done, total } \| null`                                                                                                 | real page counts; there are no percentages for other stages |

Actions: `selectFile(file)`, `analyze(consent)` (does nothing without `true`; also the retry action, reusing extracted text), `cancel()`, `reset()`, `showResult(result)`.

### `useDocumentViewer(doc)`

`{ canvasRef, page, total, goTo(page) }`. Attach `canvasRef` to a `<canvas>` that is mounted whenever `doc` is not null. Source navigation is `goTo(source.page)`.

### `useAnalysisHistory()`

`{ enabled, entries: { id, savedAt, result }[], setEnabled, save(result), remove(id), clear() }`. Opt-in, max 10. Call `save` once per fresh result (see the effect in `App.tsx`).

### `useJsonExport(result)`

`{ json, copy(), copyStatus: 'idle' | 'copied' | 'failed', download() }`. Mount only when a result exists.

## Result schema

Types come from `shared/schema.ts`. Required (from the brief): `document`, `summary`, `keyPoints`, `entities`, `amounts`, `dates`, `keywords`.

Optional extensions:

- `amounts[]`: `category`, `taxBasis`, `frequency`, `status`, `effectiveDate`, `source`
- `dates[]`: `category`, `source`
- `source`: `{ page, quote, method: 'text' | 'ocr', verified }`
- `insights.amendments[]`: `{ kind: 'amendment' | 'inconsistency', subject, originalValue, updatedValue, effectiveDate, originalSource, updatedSource, explanation }`
- `insights.securityFindings[]`: `{ page, excerpt, detectedBy }`
- `insights.keyPointSources[]`: same order as `keyPoints`
- `insights.warnings[]`: Polish strings
- `insights.processing`: `textPages, ocrPages[], unreadablePages[], incomplete, chunks, aiMs, validationMs, extractionMs, ocrMs, totalMs`

## Selectors (`shared/selectors.ts`)

`currencies`, `amountsByCurrency`, `amountsByCategory`, `recurringAmounts`, `oneTimeAmounts`, `amendedAmounts`, `sourcePages`, `timeline`. None sums amounts; the UI must not either.

## Errors

All codes and Polish messages are in `ERROR_MESSAGES` (`shared/api.ts`): `NOT_PDF`, `FILE_TOO_LARGE`, `FILE_EMPTY`, `PDF_ENCRYPTED`, `PDF_CORRUPT`, `PDF_NO_TEXT`, `DOCUMENT_TOO_LONG`, `BAD_REQUEST`, `FORBIDDEN_ORIGIN`, `RATE_LIMITED`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_INVALID_RESPONSE`, `NOT_CONFIGURED`, `NETWORK`, `UNKNOWN`.

## Rules the new UI must keep

- Explicit consent checkbox before analysis, mentioning the external AI provider.
- Keyboard-operable upload (a real `<input type="file">`), visible focus, live region for status, `role="alert"` for errors.
- Works at 360 px without horizontal scrolling; readable contrast; Polish copy.
- Never render document or AI text as HTML.
- Do not show "verified" unless `source.verified` is true.
- The built page has a Content Security Policy (`vite.config.ts`): web fonts, icon CDNs and the Tailwind CDN are blocked. Bundle any such asset locally.

## End-to-end tests rely on

Button names `Analizuj`, `Spróbuj ponownie`, `Pobierz JSON`, `Użyj przykładowego dokumentu`, `Wyczyść`, `Wyczyść historię`, `str. N`; headings `Podsumowanie`, `Podejrzane treści w dokumencie`; checkbox labels starting `Rozumiem` and `Zapisuj wyniki`. Keep them or update `tests/e2e/app.spec.ts`.

## Example data

`public/przyklad.pdf` is a synthetic offer. `tests/helpers.ts` (`modelOutput`) is a development fixture for a model response.
