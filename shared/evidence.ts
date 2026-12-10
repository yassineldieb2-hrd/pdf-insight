import type { PageText } from './api.ts';
import type { Source } from './schema.ts';
import { containsNumber, normalizeText } from './text.ts';

export interface Citation {
  page: number;
  quote: string;
}

const MIN_QUOTE = 4;

export function createVerifier(pages: readonly PageText[]) {
  const index = pages.map((p) => ({ ...p, normalized: normalizeText(p.text) }));

  /**
   * A quote is verified only when it literally occurs on a page (after
   * normalization). If the model named the wrong page, the real one is used.
   * `mustContain` additionally requires the extracted value inside the quote.
   */
  return function verify(citation: Citation, mustContain?: number): Source {
    const needle = normalizeText(citation.quote);
    const cited = index.find((p) => p.page === citation.page);
    const found =
      needle.length < MIN_QUOTE
        ? undefined
        : cited?.normalized.includes(needle)
          ? cited
          : index.find((p) => p.normalized.includes(needle));
    const valueOk = mustContain === undefined || containsNumber(citation.quote, mustContain);
    return {
      page: found?.page ?? citation.page,
      quote: citation.quote,
      method: (found ?? cited)?.method ?? 'text',
      verified: Boolean(found) && valueOk,
    };
  };
}
