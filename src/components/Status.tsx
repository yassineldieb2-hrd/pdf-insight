import type { AnalysisState, AnalysisStatus } from '../hooks/useAnalysis.ts';

const LABELS: Record<AnalysisStatus, string> = {
  empty: 'Nie wybrano dokumentu.',
  selected: 'Plik gotowy do analizy.',
  extracting: 'Odczytywanie tekstu…',
  ocr: 'Rozpoznawanie skanów (OCR)…',
  analyzing: 'Analiza AI…',
  validating: 'Sprawdzanie wyniku…',
  completed: 'Analiza zakończona.',
  failed: 'Analiza nie powiodła się.',
  cancelled: 'Analiza anulowana.',
};

export function Status({ status, ocrProgress }: Pick<AnalysisState, 'status' | 'ocrProgress'>) {
  return (
    <p role="status" aria-live="polite">
      {LABELS[status]}
      {ocrProgress && ` Strona ${ocrProgress.done + 1} z ${ocrProgress.total}.`}
    </p>
  );
}
