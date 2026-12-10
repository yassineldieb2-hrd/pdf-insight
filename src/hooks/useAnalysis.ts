import { useCallback, useEffect, useRef, useState } from 'react';
import { AppError, type ErrorCode, type PageText } from '../../shared/api.ts';
import type { AnalysisResult } from '../../shared/schema.ts';
import { requestAnalysis } from '../api/client.ts';
import { recognizePages } from '../lib/ocr/ocr.ts';
import { extractText, openPdf, type PdfDocument } from '../lib/pdf/pdf.ts';
import { validatePdfFile } from '../lib/pdf/validateFile.ts';

export type AnalysisStatus =
  | 'empty'
  | 'selected'
  | 'extracting'
  | 'ocr'
  | 'analyzing'
  | 'validating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface FileInfo {
  name: string;
  size: number;
  pages: number;
}

export interface AnalysisState {
  status: AnalysisStatus;
  file: FileInfo | null;
  doc: PdfDocument | null;
  result: AnalysisResult | null;
  error: { code: ErrorCode; message: string } | null;
  /** Real page counter while OCR runs; no invented percentages. */
  ocrProgress: { done: number; total: number } | null;
}

interface Extracted {
  pages: PageText[];
  unreadable: number[];
  extractionMs: number;
  ocrMs: number;
}

const EMPTY: AnalysisState = {
  status: 'empty',
  file: null,
  doc: null,
  result: null,
  error: null,
  ocrProgress: null,
};

const toError = (error: unknown) => {
  const known = error instanceof AppError ? error : new AppError('UNKNOWN');
  return { code: known.code, message: known.message };
};

export function useAnalysis() {
  const [state, setState] = useState<AnalysisState>(EMPTY);
  const abort = useRef<AbortController | null>(null);
  const extracted = useRef<Extracted | null>(null);
  const docRef = useRef<PdfDocument | null>(null);

  /** Starting any operation invalidates the previous one, so stale results are ignored. */
  const begin = useCallback(() => {
    abort.current?.abort();
    abort.current = new AbortController();
    return abort.current.signal;
  }, []);

  const release = useCallback(() => {
    void docRef.current?.loadingTask.destroy();
    docRef.current = null;
    extracted.current = null;
  }, []);

  useEffect(() => () => abort.current?.abort(), []);

  const reset = useCallback(() => {
    begin();
    release();
    setState(EMPTY);
  }, [begin, release]);

  const selectFile = useCallback(
    async (file: File) => {
      const signal = begin();
      release();
      setState(EMPTY);
      try {
        await validatePdfFile(file);
        const doc = await openPdf(file);
        if (signal.aborted) {
          void doc.loadingTask.destroy();
          return;
        }
        docRef.current = doc;
        setState({
          ...EMPTY,
          status: 'selected',
          doc,
          file: { name: file.name, size: file.size, pages: doc.numPages },
        });
      } catch (error) {
        if (!signal.aborted) setState({ ...EMPTY, status: 'failed', error: toError(error) });
      }
    },
    [begin, release],
  );

  /** `consent` records that the user accepted sending the text to an external AI service. */
  const analyze = useCallback(
    async (consent: boolean) => {
      const { file, doc } = state;
      if (!consent || !file || !doc) return;
      const signal = begin();
      const started = performance.now();
      const update = (patch: Partial<AnalysisState>) => {
        if (!signal.aborted) setState((s) => ({ ...s, ...patch }));
      };
      try {
        update({ status: 'extracting', error: null, result: null, ocrProgress: null });
        // A retry reuses the extracted text instead of repeating extraction and OCR.
        if (!extracted.current) {
          const { pages, scanned } = await extractText(doc, signal);
          const extractionMs = performance.now() - started;
          let unreadable: number[] = [];
          let ocrMs = 0;
          if (scanned.length) {
            const ocrStart = performance.now();
            update({ status: 'ocr' });
            const ocr = await recognizePages(doc, scanned, signal, (done, total) =>
              update({ ocrProgress: { done, total } }),
            );
            ocrMs = performance.now() - ocrStart;
            for (const page of ocr.pages) pages[page.page - 1] = page;
            unreadable = ocr.failed;
          }
          signal.throwIfAborted();
          extracted.current = { pages, unreadable, extractionMs, ocrMs };
        }
        const data = extracted.current;
        if (!data.pages.some((p) => p.text.trim())) throw new AppError('PDF_NO_TEXT');
        update({ status: 'analyzing', ocrProgress: null });
        const result = await requestAnalysis(
          {
            fileName: file.name,
            totalPages: file.pages,
            pages: data.pages,
            unreadablePages: data.unreadable,
            consent: true,
          },
          signal,
          () => update({ status: 'validating' }),
        );
        const processing = result.insights?.processing;
        if (processing) {
          processing.extractionMs = Math.round(data.extractionMs);
          processing.ocrMs = Math.round(data.ocrMs);
          processing.totalMs = Math.round(performance.now() - started);
        }
        update({ status: 'completed', result });
      } catch (error) {
        update({ status: 'failed', error: toError(error), ocrProgress: null });
      }
    },
    [state, begin],
  );

  const cancel = useCallback(() => {
    abort.current?.abort();
    setState((s) => ({ ...s, status: 'cancelled', ocrProgress: null }));
  }, []);

  /** Shows a stored result; there is no PDF behind it, so the viewer is unavailable. */
  const showResult = useCallback(
    (result: AnalysisResult) => {
      begin();
      release();
      setState({ ...EMPTY, status: 'completed', result });
    },
    [begin, release],
  );

  return { ...state, selectFile, analyze, cancel, reset, showResult };
}
