import { describe, expect, it } from 'vitest';
import { validatePdfFile } from '../../src/lib/pdf/validateFile.ts';

const file = (
  content: string | Uint8Array<ArrayBuffer>,
  name = 'a.pdf',
  type = 'application/pdf',
) => new File([content], name, { type });
const code = (f: File) =>
  validatePdfFile(f).then(
    () => 'ok',
    (e: { code: string }) => e.code,
  );

describe('file validation', () => {
  it('accepts a PDF signature', async () => expect(await code(file('%PDF-1.7\n'))).toBe('ok'));
  it('rejects an empty file', async () => expect(await code(file(''))).toBe('FILE_EMPTY'));
  it('rejects a file over 10 MB', async () => {
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    expect(await code(file(big))).toBe('FILE_TOO_LARGE');
  });
  it.each([
    ['text renamed to .pdf', file('hello')],
    ['wrong extension', file('%PDF-1.7', 'a.txt')],
    ['wrong MIME type', file('%PDF-1.7', 'a.pdf', 'image/png')],
  ])('rejects %s', async (_label, input) => expect(await code(input)).toBe('NOT_PDF'));
});
