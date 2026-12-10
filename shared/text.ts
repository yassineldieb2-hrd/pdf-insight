/** Canonical form used to compare model quotations with extracted text. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\u00ad/g, '')
    .replace(/[„”“"«»‟]/g, '"')
    .replace(/[‘’‚']/g, "'")
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Matches every number in a text, accepting Polish ("184 500,00", "68.080,50") and
 * English ("184,500.00") formats.
 */
const NUMBER = /\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d+)?/g;

export const findNumbers = (text: string): number[] =>
  (text.match(NUMBER) ?? []).map(parseLocaleNumber).filter((n) => Number.isFinite(n));

export function parseLocaleNumber(raw: string): number {
  const compact = raw.replace(/[ \u00a0\u202f]/g, '');
  const decimal = /[.,](\d{1,2})$/.exec(compact);
  const integer = decimal ? compact.slice(0, decimal.index) : compact;
  // A lone separator followed by three digits is a thousands separator.
  const joined = integer.replace(/[.,](?=\d{3}(?:\D|$))/g, '');
  return Number(decimal ? `${joined}.${decimal[1]}` : joined);
}

export const containsNumber = (text: string, value: number): boolean =>
  findNumbers(text).some((n) => Math.abs(n - Math.abs(value)) < 0.005);

const CURRENCY_MARK = /^\s*(zł|[A-Z]{3}\b|€|\$)|(zł|\b[A-Z]{3}|€|\$)\s*$/;

/** True when the value is written as money, not merely as a digit in a date or list. */
export function containsMoney(text: string, value: number): boolean {
  return [...text.matchAll(NUMBER)].some((match) => {
    if (Math.abs(parseLocaleNumber(match[0]) - Math.abs(value)) >= 0.005) return false;
    const before = text.slice(Math.max(0, match.index - 5), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 5);
    return CURRENCY_MARK.test(after) || CURRENCY_MARK.test(before);
  });
}

// A full stop after these is usually not the end of a sentence.
const BOUNDARY =
  /(?<!\b(?:sp|z|o|S|A|r|nr|ul|art|ust|pkt|tj|np|dr|inż|godz|ok|poz|Sp))[.!?]+\s+(?=\p{Lu})/gu;

const countSentences = (text: string): number => text.trim().split(BOUNDARY).length;

/**
 * The model may pack two sentences into one array item. Whole items are kept
 * while the total stays within the limit, so no sentence is ever cut in half.
 */
export function joinSentences(items: readonly string[], max: number): string {
  const kept: string[] = [];
  let total = 0;
  for (const item of items) {
    total += countSentences(item);
    if (kept.length && total > max) break;
    kept.push(item.trim());
  }
  return kept.join(' ');
}
