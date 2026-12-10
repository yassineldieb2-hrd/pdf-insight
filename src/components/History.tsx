import type { AnalysisResult } from '../../shared/schema.ts';
import type { useAnalysisHistory } from '../hooks/useAnalysisHistory.ts';

type Props = ReturnType<typeof useAnalysisHistory> & {
  onOpen: (result: AnalysisResult) => void;
};

export function History({ enabled, entries, setEnabled, remove, clear, onOpen }: Props) {
  return (
    <section>
      <h2>Historia</h2>
      <label>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />{' '}
        Zapisuj wyniki w tej przeglądarce (bez plików PDF i pełnego tekstu)
      </label>
      {entries.length > 0 && (
        <>
          <ul>
            {entries.map((e) => (
              <li key={e.id}>
                <button type="button" className="link" onClick={() => onOpen(e.result)}>
                  {e.result.document.fileName}
                </button>{' '}
                {new Date(e.savedAt).toLocaleString('pl-PL')}{' '}
                <button type="button" onClick={() => remove(e.id)}>
                  Usuń
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={clear}>
            Wyczyść historię
          </button>
        </>
      )}
    </section>
  );
}
