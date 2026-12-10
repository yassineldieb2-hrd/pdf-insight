import { useCallback, useState } from 'react';
import type { AnalysisResult } from '../../shared/schema.ts';
import { jsonFileName, toJson } from '../lib/exportJson.ts';

export function useJsonExport(result: AnalysisResult) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const json = toJson(result);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  }, [json]);

  const download = useCallback(() => {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = jsonFileName(result.document.fileName);
    link.click();
    URL.revokeObjectURL(url);
  }, [json, result.document.fileName]);

  return { json, copy, copyStatus, download };
}
