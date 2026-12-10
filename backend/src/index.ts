import { AppError, LIMITS, analyzeRequestSchema, type ErrorCode } from '../../shared/api.ts';
import { analyze } from './analyze.ts';
import { createProvider } from './providers/index.ts';
import type { ProviderEnv } from './providers/types.ts';

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env extends ProviderEnv {
  ALLOWED_ORIGINS?: string;
  PER_CLIENT_LIMIT?: RateLimiter;
  GLOBAL_LIMIT?: RateLimiter;
}

const STATUS: Partial<Record<ErrorCode, number>> = {
  BAD_REQUEST: 400,
  PDF_NO_TEXT: 422,
  DOCUMENT_TOO_LONG: 413,
  FILE_TOO_LARGE: 413,
  FORBIDDEN_ORIGIN: 403,
  RATE_LIMITED: 429,
  AI_TIMEOUT: 504,
  AI_UNAVAILABLE: 502,
  AI_INVALID_RESPONSE: 502,
  NOT_CONFIGURED: 503,
};

/** Per-isolate ceiling on simultaneous analyses. */
const MAX_IN_FLIGHT = 5;
let inFlight = 0;

function reply(body: unknown, status: number, origin: string | null): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    vary: 'origin',
  });
  if (origin) headers.set('access-control-allow-origin', origin);
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
}

/** Reads the body while counting, so a lying or missing Content-Length cannot bypass the limit. */
async function readLimited(request: Request): Promise<string> {
  if (Number(request.headers.get('content-length')) > LIMITS.requestBytes) {
    throw new AppError('DOCUMENT_TOO_LONG');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > LIMITS.requestBytes) throw new AppError('DOCUMENT_TOO_LONG');
    chunks.push(chunk);
  }
  return new Blob(chunks as BlobPart[]).text();
}

async function checkRateLimits(request: Request, env: Env): Promise<void> {
  const client = request.headers.get('cf-connecting-ip') ?? 'local';
  for (const [limiter, key] of [
    [env.PER_CLIENT_LIMIT, client],
    [env.GLOBAL_LIMIT, 'all'],
  ] as const) {
    if (limiter && !(await limiter.limit({ key })).success) throw new AppError('RATE_LIMITED');
  }
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim());
  const requestOrigin = request.headers.get('origin');
  const origin = requestOrigin && allowed.includes(requestOrigin) ? requestOrigin : null;
  const fail = (code: ErrorCode) => reply({ error: { code } }, STATUS[code] ?? 500, origin);

  if (new URL(request.url).pathname !== '/analyze') return reply({ error: {} }, 404, origin);
  if (!origin) return fail('FORBIDDEN_ORIGIN');
  if (request.method === 'OPTIONS') {
    const response = reply(null, 204, origin);
    response.headers.set('access-control-allow-methods', 'POST');
    response.headers.set('access-control-allow-headers', 'content-type');
    response.headers.set('access-control-max-age', '86400');
    return response;
  }
  if (request.method !== 'POST') return reply({ error: {} }, 405, origin);
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return fail('BAD_REQUEST');
  }

  try {
    await checkRateLimits(request, env);
    let json: unknown;
    const raw = await readLimited(request);
    try {
      json = JSON.parse(raw);
    } catch {
      throw new AppError('BAD_REQUEST');
    }
    const parsed = analyzeRequestSchema.safeParse(json);
    if (!parsed.success) throw new AppError('BAD_REQUEST');

    const provider = createProvider(env);
    if (inFlight >= MAX_IN_FLIGHT) throw new AppError('RATE_LIMITED');
    inFlight++;
    try {
      return reply(await analyze(parsed.data, provider, request.signal), 200, origin);
    } finally {
      inFlight--;
    }
  } catch (error) {
    // Only a known code leaves the server: no stack traces, no document content.
    return fail(error instanceof AppError ? error.code : 'UNKNOWN');
  }
}

export default { fetch: handle };
