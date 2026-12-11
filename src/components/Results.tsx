import type { ReactNode } from 'react';
import type { AnalysisResult, Source } from '../../shared/schema.ts';
import { timeline } from '../../shared/selectors.ts';
import { useJsonExport } from '../hooks/useJsonExport.ts';

interface Props {
  result: AnalysisResult;
  /** Omitted when no PDF is loaded (results opened from history). */
  onShowPage?: ((page: number) => void) | undefined;
}

const money = (value: number, currency: string) =>
  new Intl.NumberFormat('pl-PL', { style: 'currency', currency }).format(value);

function PageLink({
  page,
  label,
  onShowPage,
}: { page: number; label: string } & Pick<Props, 'onShowPage'>) {
  if (!onShowPage) return <>{label}</>;
  return (
    <button type="button" className="link" onClick={() => onShowPage(page)}>
      {label}
    </button>
  );
}

function SourceNote({
  source,
  onShowPage,
}: { source?: Source | null | undefined } & Pick<Props, 'onShowPage'>) {
  if (!source) return null;
  const label = `str. ${source.page}${source.method === 'ocr' ? ' (OCR)' : ''}`;
  return (
    <small className="source" title={source.quote}>
      <PageLink page={source.page} label={label} onShowPage={onShowPage} />{' '}
      {source.verified ? 'cytat potwierdzony' : 'cytat niepotwierdzony'}
    </small>
  );
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty?: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <h3>{title}</h3>
      {empty ? <p>Brak danych.</p> : children}
    </section>
  );
}

const List = ({ items }: { items: string[] }) => (
  <ul>
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

export function Results({ result, onShowPage }: Props) {
  const { json, copy, copyStatus, download } = useJsonExport(result);
  const { document: doc, entities, insights } = result;
  return (
    <div className="results">
      <h2>{doc.title ?? doc.fileName}</h2>
      <dl>
        <dt>Plik</dt>
        <dd>{doc.fileName}</dd>
        <dt>Strony</dt>
        <dd>{doc.pages}</dd>
        <dt>Typ</dt>
        <dd>{doc.type}</dd>
        <dt>Język</dt>
        <dd>{doc.language}</dd>
        <dt>Data</dt>
        <dd>{doc.date ?? 'brak'}</dd>
      </dl>

      {insights?.warnings.map((w) => (
        <p key={w} className="warning">
          {w}
        </p>
      ))}
      {!!insights?.securityFindings.length && (
        <section className="warning">
          <h3>Podejrzane treści w dokumencie</h3>
          <p>Te fragmenty wyglądają na instrukcje dla AI i nie są traktowane jako fakty.</p>
          <ul>
            {insights.securityFindings.map((f) => (
              <li key={`${f.page}-${f.excerpt}`}>
                <PageLink page={f.page} label={`str. ${f.page}`} onShowPage={onShowPage} />:{' '}
                {f.excerpt}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section title="Podsumowanie">
        <p>{result.summary}</p>
      </Section>
      <Section title="Najważniejsze informacje" empty={!result.keyPoints.length}>
        <ul>
          {result.keyPoints.map((point, i) => (
            <li key={point}>
              {point} <SourceNote source={insights?.keyPointSources[i]} onShowPage={onShowPage} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Organizacje" empty={!entities.organizations.length}>
        <List items={entities.organizations} />
      </Section>
      <Section title="Osoby" empty={!entities.people.length}>
        <List items={entities.people} />
      </Section>

      {!!insights?.amendments.length && (
        <Section title="Zmiany i niezgodności">
          <ul>
            {insights.amendments.map((a, i) => (
              <li key={i}>
                <strong>{a.kind === 'amendment' ? 'Zmiana' : 'Możliwa niezgodność'}:</strong>{' '}
                {a.subject}: {a.originalValue ?? '—'} → {a.updatedValue ?? '—'}
                {a.effectiveDate && ` (od ${a.effectiveDate})`}. {a.explanation}{' '}
                <SourceNote source={a.originalSource} onShowPage={onShowPage} />{' '}
                <SourceNote source={a.updatedSource} onShowPage={onShowPage} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Kwoty" empty={!result.amounts.length}>
        <ul>
          {result.amounts.map((a, i) => (
            <li key={i}>
              <strong>{money(a.value, a.currency)}</strong> — {a.context}{' '}
              <SourceNote source={a.source} onShowPage={onShowPage} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Oś czasu" empty={!result.dates.length}>
        <ul>
          {timeline(result).map((d, i) => (
            <li key={i}>
              <time dateTime={d.date}>{d.date}</time> — {d.context}{' '}
              <SourceNote source={d.source} onShowPage={onShowPage} />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Słowa kluczowe" empty={!result.keywords.length}>
        <p>{result.keywords.join(', ')}</p>
      </Section>

      <Section title="JSON">
        <button type="button" className="primary" onClick={download}>
          Pobierz JSON
        </button>{' '}
        <button type="button" onClick={() => void copy()}>
          Kopiuj JSON
        </button>
        <span role="status">
          {copyStatus === 'copied' && ' Skopiowano.'}
          {copyStatus === 'failed' && ' Nie udało się skopiować.'}
        </span>
        <details>
          <summary>Podgląd JSON</summary>
          <pre tabIndex={0}>{json}</pre>
        </details>
      </Section>
    </div>
  );
}
