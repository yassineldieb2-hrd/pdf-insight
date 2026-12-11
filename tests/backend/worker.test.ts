import { afterEach, describe, expect, it, vi } from 'vitest';
import { handle, type Env } from '../../backend/src/index.ts';
import { LIMITS } from '../../shared/api.ts';
import { modelOutput, request } from '../helpers.ts';

const ORIGIN = 'https://demo.github.io';
const SECRET = 'test-secret-value';
const env: Env = {
  ALLOWED_ORIGINS: ORIGIN,
  AI_PROVIDER: 'gemini',
  AI_MODEL: 'test-model',
  AI_API_KEY: SECRET,
};

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://api.test/analyze', {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const upstream = (response: () => Response | Promise<Response>) => {
  const spy = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => response());
  vi.stubGlobal('fetch', spy);
  return spy;
};
const gemini = (text: string) =>
  Response.json({ steps: [{ type: 'model_output', content: [{ type: 'text', text }] }] });
const errorCode = async (r: Response) =>
  ((await r.json()) as { error: { code: string } }).error.code;

afterEach(() => vi.unstubAllGlobals());

describe('worker', () => {
  it('analyses a valid request; the key travels only in the upstream header', async () => {
    const spy = upstream(() => gemini(JSON.stringify(modelOutput())));
    const response = await handle(post(request()), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(await response.text()).not.toContain(SECRET);
    const init = spy.mock.calls[0]![1];
    expect(init.headers).toMatchObject({ 'x-goog-api-key': SECRET });
    expect(JSON.parse(init.body as string)).toMatchObject({ store: false, model: 'test-model' });
  });

  it.each(['https://evil.example', ''])('refuses origin "%s" without calling the AI', async (o) => {
    const spy = upstream(() => gemini('{}'));
    const response = await handle(post(request(), { origin: o }), env);
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it.each([
    ['not json', '{'],
    ['no consent', { ...request(), consent: false }],
    ['client-chosen model', { ...request(), model: 'other' }],
    ['page out of range', { ...request(), pages: [{ page: 9, text: 'x', method: 'text' }] }],
  ])('rejects %s', async (_label, body) => {
    const response = await handle(post(body), env);
    expect(await errorCode(response)).toBe('BAD_REQUEST');
  });

  it('rejects an oversized body', async () => {
    const response = await handle(post('x'.repeat(LIMITS.requestBytes + 1)), env);
    expect(response.status).toBe(413);
  });

  it('applies the rate limiter', async () => {
    const limited = { ...env, PER_CLIENT_LIMIT: { limit: async () => ({ success: false }) } };
    const response = await handle(post(request()), limited);
    expect(response.status).toBe(429);
  });

  it('maps provider timeouts', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(AbortSignal.abort());
    upstream(() => Promise.reject(new DOMException('aborted', 'AbortError')));
    expect(await errorCode(await handle(post(request()), env))).toBe('AI_TIMEOUT');
  });

  it('returns only a code when the provider errors', async () => {
    upstream(() => new Response(`key ${SECRET} is wrong`, { status: 500 }));
    const response = await handle(post(request()), env);
    expect(await response.json()).toEqual({ error: { code: 'AI_UNAVAILABLE' } });
  });

  it('reports invalid AI output after one retry', async () => {
    const spy = upstream(() => gemini('nonsense'));
    expect(await errorCode(await handle(post(request()), env))).toBe('AI_INVALID_RESPONSE');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('says it is not configured when the key is missing', async () => {
    const response = await handle(post(request()), { ...env, AI_API_KEY: '' });
    expect(response.status).toBe(503);
  });
});

describe('model fallback', () => {
  it('tries the next model when one is overloaded', async () => {
    const models: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      models.push((JSON.parse(init.body as string) as { model: string }).model);
      return models.length === 1
        ? new Response('{}', { status: 503 })
        : gemini(JSON.stringify(modelOutput()));
    });
    const response = await handle(post(request()), { ...env, AI_FALLBACK_MODELS: 'backup' });
    expect(response.status).toBe(200);
    expect(models).toEqual(['test-model', 'backup']);
  });
});
