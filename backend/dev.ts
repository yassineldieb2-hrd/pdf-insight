// Local development server around the same handler the Worker runs.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { handle } from './src/index.ts';

if (existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');
const port = Number(process.env.PORT ?? 8787);

createServer((req, res) => {
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
  const request = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method ?? 'GET',
    headers,
    signal: abort.signal,
    ...(hasBody ? { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' } : {}),
  });
  void handle(request, process.env).then(async (response) => {
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
}).listen(port, () => process.stdout.write(`API on http://localhost:${port}/analyze\n`));
