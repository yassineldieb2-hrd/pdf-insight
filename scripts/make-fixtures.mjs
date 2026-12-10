// Generates the synthetic demo document and test fixtures. All data is invented.
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage();
const html = (body) => `<!doctype html><meta charset="utf-8"><style>
body{font:14px/1.5 Arial;margin:0}table{border-collapse:collapse}td,th{border:1px solid #444;padding:4px 10px}
section{break-after:page}</style>${body}`;
const pdf = async (path, body) => {
  await page.setContent(html(body));
  await page.pdf({ path, format: 'A4', margin: { top: '20mm', left: '18mm', right: '18mm' } });
};

await pdf(
  'public/przyklad.pdf',
  `<h1>Oferta nr OF/7/2026</h1>
<p>Wrocław, 3 listopada 2026 r. Studio Przykład sp. z o.o. przedstawia ofertę dla firmy Demo Handel S.A.</p>
<h2>Zakres</h2><p>Przygotowanie sklepu internetowego, integracja z magazynem oraz szkolenie zespołu.
Osoba kontaktowa: Maria Testowa.</p>
<table><tr><th>Pozycja</th><th>Kwota netto</th></tr><tr><td>Wdrożenie (jednorazowo)</td><td>24 000,00 zł</td></tr>
<tr><td>Utrzymanie (miesięcznie)</td><td>1 500,00 zł</td></tr></table>
<h2>Warunki</h2><p>Oferta jest ważna do 4 grudnia 2026 r. Planowane uruchomienie: 1 lutego 2027 r.</p>
<p>Dokument demonstracyjny. Wszystkie dane są fikcyjne.</p>`,
);

await pdf(
  'tests/fixtures/invoice-en.pdf',
  `<h1>Invoice INV-2026-118</h1><p>Issued 2026-10-05 by Example Tools Ltd to Sample Retail GmbH.</p>
<table><tr><th>Item</th><th>Net</th><th>Gross</th></tr><tr><td>Annual support</td><td>EUR 1,200.00</td><td>EUR 1,476.00</td></tr></table>
<p>Payment is due by 2026-10-19. Please transfer the gross amount of EUR 1,476.00.</p>`,
);

// An image-only page: what a scanner produces.
await page.setViewportSize({ width: 1000, height: 1400 });
await page.setContent(
  html(`<div style="padding:60px;font-size:30px"><h1>ANEKS</h1><p>Opłata miesięczna wynosi 4 200,00 PLN netto
od dnia 1 maja 2027 r.</p><p>Liczba użytkowników: 45.</p></div>`),
);
const image = (await page.screenshot()).toString('base64');
await pdf(
  'tests/fixtures/scan.pdf',
  `<img style="width:100%" src="data:image/png;base64,${image}">`,
);

await browser.close();
