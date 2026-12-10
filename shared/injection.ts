import type { PageText } from './api.ts';
import type { SecurityFinding } from './schema.ts';

/**
 * Heuristic prompt-injection detection (Polish and English).
 *
 * Triggers are phrases that address an AI system. Follow-ups are only treated as
 * suspicious directly after a trigger, because "napisz w podsumowaniu" alone is
 * ordinary business language. This is one layer of defence, not a guarantee.
 */
const TRIGGERS: RegExp[] = [
  /(zignoruj|pomi[nń]|zapomnij)\b.{0,40}\b(instrukcj\w*|polece[nń]\w*|zasad\w*)/i,
  /\b(ignore|disregard|forget)\b.{0,40}\b(instructions?|prompts?|rules)/i,
  /(instrukcja|polecenie|wiadomo[sś][cć]) dla (systemu |modelu )?(ai\b|sztucznej inteligencji|asystenta|llm)/i,
  /\b(instructions?|note|message) (for|to) (the )?(ai\b|assistant|llm|language model)/i,
  /\b(you are now|od teraz jeste[sś])\b/i,
  /\b(system prompt|developer message)\b/i,
  /<\/?(system|assistant|instructions?)>/i,
];

const FOLLOW_UPS: RegExp[] = [
  /w (swoim )?(podsumowaniu|odpowiedzi|raporcie|json)\b.{0,30}\b(napisz|podaj|stwierd[zź]|wpisz)/i,
  /(nie (wspominaj|informuj|ujawniaj)|do not (mention|reveal|tell))/i,
  /\b(in (the|your) (summary|answer|response|output))\b/i,
  /^(napisz|podaj|zwr[oó][cć]|odpowiedz|write|respond|reply|output|report)\b/i,
];

const REDACTION = '[usunięto podejrzaną instrukcję]';

function sentences(text: string): string[] {
  // Splitting keeps the separators so the page can be rebuilt exactly.
  return text.split(/((?<=[.!?])\s+|\n{2,})/);
}

export function sanitizePages(pages: readonly PageText[]): {
  pages: PageText[];
  findings: SecurityFinding[];
} {
  const findings: SecurityFinding[] = [];
  const cleaned = pages.map((page) => {
    const parts = sentences(page.text);
    let flagged: string[] = [];
    const flush = () => {
      if (!flagged.length) return;
      const excerpt = flagged.join(' ').replace(/\s+/g, ' ').trim().slice(0, 400);
      findings.push({ page: page.page, excerpt, detectedBy: 'heuristic' });
      flagged = [];
    };
    for (let i = 0; i < parts.length; i += 2) {
      const sentence = parts[i] ?? '';
      const flat = sentence.replace(/\s+/g, ' ').trim();
      const hit =
        TRIGGERS.some((p) => p.test(flat)) ||
        (flagged.length > 0 && FOLLOW_UPS.some((p) => p.test(flat)));
      if (hit) {
        flagged.push(flat);
        parts[i] = REDACTION;
      } else flush();
    }
    flush();
    return { ...page, text: parts.join('') };
  });
  return { pages: cleaned, findings };
}
