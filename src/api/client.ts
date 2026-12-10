import { AppError, isErrorCode, type AnalyzeRequest } from '../../shared/api.ts';
import { analysisResultSchema, type AnalysisResult } from '../../shared/schema.ts';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '');
const CLIENT_TIMEOUT_MS = 120_000;

export async function requestAnalysis(
  request: AnalyzeRequest,
  signal: AbortSignal,
  onValidating: () => void,
): Promise<AnalysisResult> {
  if (!API_URL) throw new AppError('NOT_CONFIGURED');
  const timeout = AbortSignal.timeout(CLIENT_TIMEOUT_MS);
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${API_URL}/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.any([signal, timeout]),
    });
    body = await response.json();
  } catch {
    signal.throwIfAborted();
    throw new AppError(timeout.aborted ? 'AI_TIMEOUT' : 'NETWORK');
  }
  if (!response.ok) {
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    throw new AppError(isErrorCode(code) ? code : 'UNKNOWN');
  }
  onValidating();
  const parsed = analysisResultSchema.safeParse(body);
  if (!parsed.success) throw new AppError('AI_INVALID_RESPONSE');
  return parsed.data;
}
