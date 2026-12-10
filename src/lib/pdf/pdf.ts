import {
  GlobalWorkerOptions,
  PasswordException,
  getDocument,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { AppError, LIMITS, type PageText } from '../../../shared/api.ts';
import { layoutText, type TextFragment } from './layout.ts';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Pages with less text than this are treated as scans and sent to OCR. */
const MIN_TEXT_CHARS = 100;
const asset = (path: string) => `${import.meta.env.BASE_URL}pdfjs/${path}/`;

export type PdfDocument = PDFDocumentProxy;

export async function openPdf(file: File): Promise<PdfDocument> {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: asset('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: asset('standard_fonts'),
    wasmUrl: asset('wasm'),
  });
  try {
    return await task.promise;
  } catch (error) {
    throw new AppError(error instanceof PasswordException ? 'PDF_ENCRYPTED' : 'PDF_CORRUPT');
  }
}

async function pageText(page: PDFPageProxy): Promise<string> {
  const content = await page.getTextContent();
  const fragments: TextFragment[] = content.items.flatMap((item) =>
    'str' in item
      ? [
          {
            str: item.str,
            x: item.transform[4] as number,
            y: item.transform[5] as number,
            width: item.width,
            height: item.height || Math.abs(item.transform[3] as number),
          },
        ]
      : [],
  );
  return layoutText(fragments);
}

export interface Extraction {
  pages: PageText[];
  /** Page numbers that need OCR. */
  scanned: number[];
}

export async function extractText(doc: PdfDocument, signal: AbortSignal): Promise<Extraction> {
  if (doc.numPages > LIMITS.pages) throw new AppError('DOCUMENT_TOO_LONG');
  const pages: PageText[] = [];
  const scanned: number[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    signal.throwIfAborted();
    const text = await pageText(await doc.getPage(n));
    if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) scanned.push(n);
    pages.push({ page: n, text, method: 'text' });
  }
  return { pages, scanned };
}

export async function renderPage(
  doc: PdfDocument,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  targetWidth: number,
): Promise<void> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: targetWidth / base.width });
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, viewport }).promise;
}
