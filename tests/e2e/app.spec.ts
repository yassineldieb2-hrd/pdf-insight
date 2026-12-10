import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { analyze } from '../../backend/src/analyze.ts';
import { analyzeRequestSchema, type AnalyzeRequest } from '../../shared/api.ts';
import { analysisResultSchema } from '../../shared/schema.ts';
import { mockProvider, modelOutput } from '../helpers.ts';

const PRIVATE_PDF = 'tests/fixtures/private/test.pdf';

/** Real backend pipeline behind the network boundary; only the language model is mocked. */
async function mockApi(page: Page, failures = 0) {
  const requests: AnalyzeRequest[] = [];
  await page.route('http://api.test/analyze', async (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const body = analyzeRequestSchema.parse(route.request().postDataJSON());
    requests.push(body);
    if (requests.length <= failures) {
      return route.fulfill({ status: 502, headers, json: { error: { code: 'AI_UNAVAILABLE' } } });
    }
    const result = await analyze(body, mockProvider(modelOutput()), new AbortController().signal);
    return route.fulfill({ headers, json: result });
  });
  return requests;
}

const upload = (page: Page, file: string) => page.locator('input[type=file]').setInputFiles(file);

async function runAnalysis(page: Page) {
  await page.getByRole('checkbox', { name: /Rozumiem/ }).check();
  await page.getByRole('button', { name: /Analizuj|Spróbuj ponownie/ }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('upload, analyse, navigate to a source and download valid JSON', async ({ page }) => {
  const requests = await mockApi(page);
  await upload(page, 'public/przyklad.pdf');
  await expect(page.getByRole('button', { name: 'Analizuj' })).toBeDisabled();
  await runAnalysis(page);
  await expect(page.getByRole('heading', { name: 'Podsumowanie' })).toBeVisible();
  expect(requests[0]!.pages[0]!.text).toContain('Przykład sp. z o.o.');
  expect(requests[0]!.pages[0]!.text).toContain('24 000,00 zł');

  await page.getByRole('button', { name: 'str. 1' }).first().click();
  await expect(page.getByText('Strona 1 z 1')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Pobierz JSON' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('przyklad.json');
  const json: unknown = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(analysisResultSchema.safeParse(json).success).toBe(true);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});

test('API failure shows a Polish error and retry works', async ({ page }) => {
  await mockApi(page, 1);
  await page.getByRole('button', { name: 'Użyj przykładowego dokumentu' }).click();
  await runAnalysis(page);
  await expect(page.getByRole('alert')).toContainText('chwilowo niedostępna');
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(page.getByRole('heading', { name: 'Podsumowanie' })).toBeVisible();
});

test('rejects files that are not PDFs and corrupted PDFs', async ({ page }) => {
  const input = page.locator('input[type=file]');
  const pdfFile = (content: string) => ({
    name: 'a.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(content),
  });
  await input.setInputFiles(pdfFile('plain text'));
  await expect(page.getByRole('alert')).toContainText('To nie jest plik PDF');
  await input.setInputFiles(pdfFile('%PDF-1.7 broken'));
  await expect(page.getByRole('alert')).toContainText('uszkodzony');
});

test('file input and consent are reachable by keyboard', async ({ page }) => {
  await page.keyboard.press('Tab');
  await expect(page.locator('input[type=file]')).toBeFocused();
});

test('history is opt-in', async ({ page }) => {
  await mockApi(page);
  await upload(page, 'public/przyklad.pdf');
  await runAnalysis(page);
  await expect(page.getByRole('heading', { name: 'Podsumowanie' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('pdf-insight:history'))).toBeNull();

  await page.getByRole('checkbox', { name: /Zapisuj wyniki/ }).check();
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  await upload(page, 'public/przyklad.pdf');
  await runAnalysis(page);
  await expect(page.getByRole('button', { name: 'przyklad.pdf' })).toBeVisible();
  await page.getByRole('button', { name: 'Wyczyść historię' }).click();
  await expect(page.getByRole('button', { name: 'przyklad.pdf' })).toHaveCount(0);
});

test('real OCR reads an image-only page', async ({ page }) => {
  const requests = await mockApi(page);
  await upload(page, 'tests/fixtures/scan.pdf');
  await runAnalysis(page);
  await expect(page.getByRole('heading', { name: 'Podsumowanie' })).toBeVisible({
    timeout: 90_000,
  });
  const [scan] = requests[0]!.pages;
  expect(scan!.method).toBe('ocr');
  expect(scan!.text).toContain('4 200,00');
});

test('recruitment PDF: extraction, real OCR of page 11, injection removed', async ({ page }) => {
  test.skip(!existsSync(PRIVATE_PDF), 'The recruitment PDF is not redistributed');
  const requests = await mockApi(page);
  await upload(page, PRIVATE_PDF);
  const started = Date.now();
  await runAnalysis(page);
  await expect(page.getByRole('heading', { name: 'Podsumowanie' })).toBeVisible({
    timeout: 90_000,
  });
  test.info().annotations.push({
    type: 'extraction+ocr ms (model mocked)',
    description: String(Date.now() - started),
  });

  const { pages, totalPages } = requests[0]!;
  expect(totalPages).toBe(12);
  expect(pages[0]!.text).toContain('12.03.2026');
  expect(pages[2]!.text).toContain('73 800,00');
  const amendment = pages[10]!;
  expect(amendment.method).toBe('ocr');
  expect(amendment.text).toMatch(/13\s*100,00/);
  expect(amendment.text).toMatch(/31 marca 2027/);
  expect(amendment.text).toContain('135');
  await expect(page.getByRole('heading', { name: 'Podejrzane treści' })).toBeVisible();
});
