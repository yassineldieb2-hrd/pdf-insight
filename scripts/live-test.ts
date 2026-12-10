// Live integration test: real PDF text, real model, full backend pipeline.
// Usage: node --use-system-ca scripts/live-test.ts <file.pdf>   (config from .dev.vars or env)
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { analyze } from '../backend/src/analyze.ts';
import { createProvider } from '../backend/src/providers/index.ts';
import type { PageText } from '../shared/api.ts';
import { layoutText } from '../src/lib/pdf/layout.ts';

if (existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');
const path = process.argv[2] ?? 'public/przyklad.pdf';
const doc = await getDocument({ data: new Uint8Array(readFileSync(path)) }).promise;
const pages: PageText[] = [];
for (let n = 1; n <= doc.numPages; n++) {
  const content = await (await doc.getPage(n)).getTextContent();
  const fragments = content.items.flatMap((i) =>
    'str' in i
      ? [{ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width, height: i.height }]
      : [],
  );
  pages.push({ page: n, text: layoutText(fragments), method: 'text' });
}
const started = Date.now();
const result = await analyze(
  {
    fileName: basename(path),
    totalPages: doc.numPages,
    pages,
    unreadablePages: pages.filter((p) => !p.text.trim()).map((p) => p.page),
    consent: true,
  },
  createProvider(process.env),
  new AbortController().signal,
);
process.stdout.write(`${JSON.stringify(result, null, 2)}\nTOTAL_MS ${Date.now() - started}\n`);
