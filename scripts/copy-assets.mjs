// Self-hosts the PDF.js data files and the OCR engine so no third-party CDN sees the visitor.
import { cp, mkdir, readdir } from 'node:fs/promises';

const modules = 'node_modules';
await mkdir('public/ocr/lang', { recursive: true });
await mkdir('public/ocr/core', { recursive: true });
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp(`${modules}/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true });
}
await cp(`${modules}/tesseract.js/dist/worker.min.js`, 'public/ocr/worker.min.js');
for (const file of await readdir(`${modules}/tesseract.js-core`)) {
  if (/^tesseract-core.*lstm.*\.(js|wasm)$/.test(file)) {
    await cp(`${modules}/tesseract.js-core/${file}`, `public/ocr/core/${file}`);
  }
}
for (const lang of ['pol', 'eng']) {
  await cp(
    `${modules}/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
    `public/ocr/lang/${lang}.traineddata.gz`,
  );
}
