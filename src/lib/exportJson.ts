import type { AnalysisResult } from '../../shared/schema.ts';

export const toJson = (result: AnalysisResult): string => JSON.stringify(result, null, 2);

export const jsonFileName = (pdfName: string): string =>
  `${pdfName.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_') || 'analiza'}.json`;
