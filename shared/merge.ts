import type { ModelOutput } from './modelOutput.ts';
import { normalizeText } from './text.ts';

export function uniqueBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Same value in a different role (net vs gross, budget vs fee) stays separate. */
export const amountKey = (a: ModelOutput['amounts'][number]): string =>
  [a.value, a.currency, a.category, a.taxBasis, a.frequency, a.status, a.effectiveDate].join('|');

export const dateKey = (d: { date: string; category?: string | undefined }): string =>
  `${d.date}|${d.category ?? ''}`;

/**
 * Deterministically combines per-chunk extractions. The narrative fields
 * (summary, key points) are produced by a separate final AI pass.
 */
export function mergeOutputs(parts: readonly ModelOutput[]): ModelOutput {
  const first = parts[0];
  if (!first) throw new Error('Nothing to merge');
  const all = <T>(pick: (part: ModelOutput) => T[]): T[] => parts.flatMap(pick);
  const name = (s: string) => normalizeText(s);
  return {
    ...first,
    amounts: uniqueBy(
      all((p) => p.amounts),
      amountKey,
    ),
    dates: uniqueBy(
      all((p) => p.dates),
      dateKey,
    ),
    organizations: uniqueBy(
      all((p) => p.organizations),
      name,
    ),
    people: uniqueBy(
      all((p) => p.people),
      name,
    ),
    keywords: uniqueBy(
      all((p) => p.keywords),
      name,
    ).slice(0, 15),
    amendments: uniqueBy(
      all((p) => p.amendments),
      (a) => [name(a.subject), a.updatedValue, a.effectiveDate].join('|'),
    ),
    suspicious: all((p) => p.suspicious),
  };
}
