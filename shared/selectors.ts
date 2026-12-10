import type { AnalysisResult, Amount, DateEntry } from './schema.ts';

/**
 * Read-only views over a result. None of them sums values: amounts in a document
 * overlap (advance vs. total) and currencies cannot be combined.
 */
export const currencies = (r: AnalysisResult): string[] => [
  ...new Set(r.amounts.map((a) => a.currency)),
];

export const amountsByCurrency = (r: AnalysisResult, currency: string): Amount[] =>
  r.amounts.filter((a) => a.currency === currency);

export const amountsByCategory = (
  r: AnalysisResult,
  category: NonNullable<Amount['category']>,
): Amount[] => r.amounts.filter((a) => a.category === category);

const RECURRING: ReadonlySet<Amount['frequency']> = new Set(['monthly', 'annual']);

export const recurringAmounts = (r: AnalysisResult): Amount[] =>
  r.amounts.filter((a) => RECURRING.has(a.frequency));

export const oneTimeAmounts = (r: AnalysisResult): Amount[] =>
  r.amounts.filter((a) => a.frequency === 'one_time');

export const amendedAmounts = (r: AnalysisResult): { original: Amount[]; updated: Amount[] } => ({
  original: r.amounts.filter((a) => a.status === 'superseded'),
  updated: r.amounts.filter((a) => a.status === 'updated'),
});

export const sourcePages = (items: readonly (Amount | DateEntry)[]): number[] =>
  [...new Set(items.flatMap((i) => (i.source?.verified ? [i.source.page] : [])))].sort(
    (a, b) => a - b,
  );

export const timeline = (r: AnalysisResult): DateEntry[] =>
  [...r.dates].sort((a, b) => a.date.localeCompare(b.date));
