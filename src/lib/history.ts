import { z } from 'zod';
import { analysisResultSchema, type AnalysisResult } from '../../shared/schema.ts';

const KEY = 'pdf-insight:history';
const OPT_IN_KEY = 'pdf-insight:history-enabled';
export const HISTORY_LIMIT = 10;

const entrySchema = z.object({
  id: z.string(),
  savedAt: z.string(),
  result: analysisResultSchema,
});

export type HistoryEntry = z.infer<typeof entrySchema>;

/** Storage can be unavailable (private mode, blocked site data); history is optional. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Quota exceeded or storage blocked: the analysis itself is unaffected.
  }
}

export const isHistoryEnabled = (): boolean => read(OPT_IN_KEY) === '1';

export const setHistoryEnabled = (enabled: boolean): void =>
  write(OPT_IN_KEY, enabled ? '1' : null);

/** Entries that no longer match the schema are dropped instead of trusted. */
export function loadHistory(): HistoryEntry[] {
  try {
    const raw: unknown = JSON.parse(read(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => {
      const parsed = entrySchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}

function store(entries: HistoryEntry[]): HistoryEntry[] {
  write(KEY, entries.length ? JSON.stringify(entries) : null);
  return loadHistory();
}

export function saveToHistory(result: AnalysisResult): HistoryEntry[] {
  const entry = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), result };
  return store([entry, ...loadHistory()].slice(0, HISTORY_LIMIT));
}

export const deleteFromHistory = (id: string): HistoryEntry[] =>
  store(loadHistory().filter((e) => e.id !== id));

export const clearHistory = (): HistoryEntry[] => store([]);
