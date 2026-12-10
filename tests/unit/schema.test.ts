import { describe, expect, it } from 'vitest';
import { analysisResultSchema } from '../../shared/schema.ts';

const valid = {
  document: {
    fileName: 'umowa.pdf',
    pages: 4,
    language: 'pl',
    type: 'umowa',
    title: 'Umowa serwisowa',
    date: '2026-09-01',
  },
  summary: 'Podsumowanie.',
  keyPoints: ['a', 'b', 'c'],
  entities: { organizations: [], people: [] },
  amounts: [{ value: 12500, currency: 'PLN', context: 'wynagrodzenie' }],
  dates: [{ date: '2026-10-01', context: 'termin płatności' }],
  keywords: [],
};
const doc = (patch: object) => ({ ...valid, document: { ...valid.document, ...patch } });
const ok = (value: unknown) => analysisResultSchema.safeParse(value).success;

describe('result schema', () => {
  it('accepts the example from the brief and null for missing data', () => {
    expect(ok(valid)).toBe(true);
    expect(ok(doc({ title: null, date: null }))).toBe(true);
  });

  it('rejects an unknown document type', () => expect(ok(doc({ type: 'list' }))).toBe(false));

  it.each(['2026-13-01', '2026-02-30', '01.09.2026', '2026-9-1'])('rejects date %s', (date) => {
    expect(ok(doc({ date }))).toBe(false);
  });

  it.each(['pol', 'xx', 'PL'])('rejects language code %s', (language) => {
    expect(ok(doc({ language }))).toBe(false);
  });

  it.each(['zł', 'PL', 'XYZ', 'pln'])('rejects currency %s', (currency) => {
    expect(ok({ ...valid, amounts: [{ value: 1, currency, context: 'x' }] })).toBe(false);
  });

  it.each(['12500', Number.NaN, Infinity, null])('rejects amount value %s', (value) => {
    expect(ok({ ...valid, amounts: [{ value, currency: 'PLN', context: 'x' }] })).toBe(false);
  });

  it('rejects a result with a required field removed', () => {
    const rest = Object.fromEntries(Object.entries(valid).filter(([key]) => key !== 'keywords'));
    expect(ok(rest)).toBe(false);
  });

  it('rejects more than seven key points', () => {
    expect(ok({ ...valid, keyPoints: Array(8).fill('x') })).toBe(false);
  });
});
