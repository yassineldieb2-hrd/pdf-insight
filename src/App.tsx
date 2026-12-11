import { useEffect, useState } from 'react';
import { History } from './components/History.tsx';
import { Results } from './components/Results.tsx';
import { Status } from './components/Status.tsx';
import { Upload } from './components/Upload.tsx';
import { useAnalysis } from './hooks/useAnalysis.ts';
import { useAnalysisHistory } from './hooks/useAnalysisHistory.ts';
import { useDocumentViewer } from './hooks/useDocumentViewer.ts';

const BUSY = new Set(['extracting', 'ocr', 'analyzing', 'validating']);

/** Presentation only. All behaviour lives in the hooks. */
export function App() {
  const analysis = useAnalysis();
  const history = useAnalysisHistory();
  const { canvasRef, page, total, goTo } = useDocumentViewer(analysis.doc);
  const [consent, setConsent] = useState(false);
  const { status, file, result, error, doc } = analysis;
  const busy = BUSY.has(status);
  const { save } = history;

  useEffect(() => {
    // Only fresh analyses have a PDF loaded, so reopened history is not saved twice.
    if (result && doc) save(result);
  }, [result, doc, save]);

  const showPage = (target: number) => {
    goTo(target);
    canvasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const loadExample = async () => {
    // The example goes through exactly the same pipeline as an uploaded file.
    const response = await fetch(`${import.meta.env.BASE_URL}przyklad.pdf`);
    const type = 'application/pdf';
    await analysis.selectFile(new File([await response.blob()], 'przyklad.pdf', { type }));
  };

  return (
    <main>
      <h1>PDF Insight</h1>
      {!file && !result && (
        <header className="hero">
          <h2>Zrozum dokument w kilka chwil.</h2>
          <p>
            Prześlij umowę, ofertę lub fakturę w PDF. Otrzymasz podsumowanie, kluczowe kwoty i daty
            ze wskazaniem strony.
          </p>
        </header>
      )}
      <Upload onFile={(f) => void analysis.selectFile(f)} />
      <p>
        <button type="button" className="link" onClick={() => void loadExample()}>
          Użyj przykładowego dokumentu
        </button>
      </p>
      <Status status={status} ocrProgress={analysis.ocrProgress} />

      {file && (
        <p>
          <strong>{file.name}</strong> — {(file.size / 1024 / 1024).toFixed(2)} MB, stron:{' '}
          {file.pages}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error.message}
        </p>
      )}

      {file && status !== 'completed' && !busy && (
        <>
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{' '}
            Rozumiem, że tekst dokumentu zostanie wysłany do zewnętrznej usługi AI (Google Gemini; w
            darmowym planie treść może być używana do ulepszania usług Google). Nie wysyłam danych
            poufnych.
          </label>
          <p>
            <button
              type="button"
              className="primary"
              disabled={!consent}
              onClick={() => void analysis.analyze(consent)}
            >
              {status === 'selected' ? 'Analizuj' : 'Spróbuj ponownie'}
            </button>
          </p>
        </>
      )}
      {busy && (
        <button type="button" onClick={analysis.cancel}>
          Anuluj
        </button>
      )}
      {(file || result) && (
        <button type="button" onClick={analysis.reset}>
          Wyczyść
        </button>
      )}

      {status === 'completed' && result && (
        <Results result={result} onShowPage={doc ? showPage : undefined} />
      )}

      {doc && (
        <section>
          <h2>Podgląd dokumentu</h2>
          <button type="button" onClick={() => goTo(page - 1)} disabled={page <= 1}>
            Poprzednia
          </button>{' '}
          <span>
            Strona {page} z {total}
          </span>{' '}
          <button type="button" onClick={() => goTo(page + 1)} disabled={page >= total}>
            Następna
          </button>
          <canvas ref={canvasRef} aria-label={`Strona ${page} dokumentu`} role="img" />
        </section>
      )}

      <History {...history} onOpen={analysis.showResult} />
    </main>
  );
}
