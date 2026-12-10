import { useCallback, useState } from 'react';
import type { AnalysisResult } from '../../shared/schema.ts';
import * as history from '../lib/history.ts';

export function useAnalysisHistory() {
  const [enabled, setEnabledState] = useState(history.isHistoryEnabled);
  const [entries, setEntries] = useState(history.loadHistory);

  const setEnabled = useCallback((value: boolean) => {
    history.setHistoryEnabled(value);
    setEnabledState(value);
  }, []);
  const save = useCallback((result: AnalysisResult) => {
    if (history.isHistoryEnabled()) setEntries(history.saveToHistory(result));
  }, []);
  const remove = useCallback((id: string) => setEntries(history.deleteFromHistory(id)), []);
  const clear = useCallback(() => setEntries(history.clearHistory()), []);

  return { enabled, entries, setEnabled, save, remove, clear };
}
