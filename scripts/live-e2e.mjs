// Live end-to-end run in a real browser: extraction, OCR and the configured AI provider.
// Needs `npm run dev` and `npm run dev:api` running. Usage: node scripts/live-e2e.mjs <file.pdf> <app-url> <out.json>
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [file = 'public/przyklad.pdf', url = 'http://localhost:5173/pdf-insight/', out] =
  process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(url);
await page.locator('input[type=file]').setInputFiles(file);
await page.getByRole('checkbox', { name: /Rozumiem/ }).check();
const started = Date.now();
const reply = page.waitForResponse(
  (r) => r.url().endsWith('/analyze') && r.request().method() === 'POST',
  { timeout: 150_000 },
);
await page.getByRole('button', { name: 'Analizuj' }).click();
const response = await reply;
const body = await response.json();
if (out) writeFileSync(out, JSON.stringify(body, null, 2));
process.stdout.write(`HTTP ${response.status()} TOTAL_MS ${Date.now() - started}\n`);
await browser.close();
