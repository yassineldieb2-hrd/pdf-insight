import { useCallback, useEffect, useRef, useState } from 'react';
import { renderPage, type PdfDocument } from '../lib/pdf/pdf.ts';

export function useDocumentViewer(doc: PdfDocument | null) {
  const [page, setPage] = useState(1);
  const [shownDoc, setShownDoc] = useState(doc);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const queue = useRef(Promise.resolve());
  const total = doc?.numPages ?? 0;

  // A new document starts at its first page.
  if (shownDoc !== doc) {
    setShownDoc(doc);
    setPage(1);
  }

  const goTo = useCallback(
    (target: number) => setPage(Math.min(Math.max(1, target), total || 1)),
    [total],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!doc || !canvas) return;
    // PDF.js cannot render twice onto one canvas at once, so renders are queued.
    queue.current = queue.current
      .then(() => renderPage(doc, page, canvas, 900))
      .catch(() => undefined);
  }, [doc, page]);

  return { canvasRef, page, total, goTo };
}
