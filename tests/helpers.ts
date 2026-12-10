import type { AnalyzeRequest } from '../shared/api.ts';
import type { ModelOutput } from '../shared/modelOutput.ts';
import type { Provider } from '../backend/src/providers/types.ts';

export const PAGE_TEXT =
  'Umowa serwisowa zawarta w dniu 01.09.2026 pomiędzy Przykład sp. z o.o. a Test S.A. ' +
  'Wynagrodzenie wynosi 12 500,00 zł netto. Termin płatności: 1 października 2026 r. '.repeat(1) +
  'Umowa obowiązuje przez 12 miesięcy i obejmuje serwis systemu informatycznego. '.repeat(4);

export const request = (pages: string[] = [PAGE_TEXT]): AnalyzeRequest => ({
  fileName: 'umowa.pdf',
  totalPages: pages.length,
  pages: pages.map((text, i) => ({ page: i + 1, text, method: 'text' })),
  unreadablePages: [],
  consent: true,
});

export const modelOutput = (patch: Partial<ModelOutput> = {}): ModelOutput => ({
  language: 'pl',
  type: 'umowa',
  title: 'Umowa serwisowa',
  date: '2026-09-01',
  summarySentences: ['Zdanie pierwsze.', 'Zdanie drugie.', 'Zdanie trzecie.'],
  keyPoints: ['A', 'B', 'C'].map((text) => ({ text, page: 1, quote: 'Umowa serwisowa' })),
  organizations: ['Przykład sp. z o.o.', 'Test S.A.'],
  people: [],
  amounts: [
    {
      value: 12500,
      currency: 'PLN',
      context: 'wynagrodzenie netto',
      category: 'fee',
      taxBasis: 'net',
      frequency: 'one_time',
      status: 'current',
      effectiveDate: null,
      page: 1,
      quote: 'Wynagrodzenie wynosi 12 500,00 zł netto',
    },
  ],
  dates: [
    {
      date: '2026-10-01',
      context: 'termin płatności',
      category: 'payment',
      page: 1,
      quote: 'Termin płatności: 1 października 2026',
    },
  ],
  keywords: ['serwis'],
  amendments: [],
  suspicious: [],
  ...patch,
});

/** Deterministic stand-in for the LLM. It records every input it receives. */
export function mockProvider(...replies: unknown[]): Provider & { inputs: string[] } {
  const inputs: string[] = [];
  return {
    inputs,
    complete: async ({ input }) => {
      inputs.push(input);
      const reply = replies[Math.min(inputs.length - 1, replies.length - 1)];
      return typeof reply === 'string' ? reply : JSON.stringify(reply);
    },
  };
}
