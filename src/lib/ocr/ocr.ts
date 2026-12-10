import type { PageText } from '../../../shared/api.ts';
import { renderPage, type PdfDocument } from '../pdf/pdf.ts';

/** Roughly 200 DPI for an A4 page: enough for body text without excess memory. */
const OCR_WIDTH = 1650;
/** OCR is the slowest stage; beyond this the result is reported as incomplete. */
export const MAX_OCR_PAGES = 20;

export interface OcrOutcome {
  pages: PageText[];
  failed: number[];
}

/** Recognizes only the given pages. The engine and language data load on first use. */
export async function recognizePages(
  doc: PdfDocument,
  pageNumbers: readonly number[],
  signal: AbortSignal,
  onPage: (done: number, total: number) => void,
): Promise<OcrOutcome> {
  const selected = pageNumbers.slice(0, MAX_OCR_PAGES);
  const outcome: OcrOutcome = { pages: [], failed: pageNumbers.slice(MAX_OCR_PAGES) };
  const { createWorker } = await import('tesseract.js');
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;

  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  const terminate = () => void worker?.terminate();
  signal.addEventListener('abort', terminate);
  try {
    worker = await createWorker(['pol', 'eng'], 1, {
      workerPath: `${base}worker.min.js`,
      corePath: `${base}core`,
      langPath: `${base}lang`,
    });
    const canvas = document.createElement('canvas');
    for (const [i, page] of selected.entries()) {
      signal.throwIfAborted();
      onPage(i, selected.length);
      try {
        await renderPage(doc, page, canvas, OCR_WIDTH);
        const { data } = await worker.recognize(canvas);
        const text = data.text.trim();
        if (text) outcome.pages.push({ page, text, method: 'ocr' });
        else outcome.failed.push(page);
      } catch {
        outcome.failed.push(page);
      }
    }
  } catch {
    signal.throwIfAborted();
    // The engine could not load: every selected page is unreadable.
    outcome.failed.push(...selected);
  } finally {
    signal.removeEventListener('abort', terminate);
    terminate();
  }
  signal.throwIfAborted();
  return outcome;
}
