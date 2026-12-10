import { AppError, LIMITS } from '../../../shared/api.ts';

const PDF_SIGNATURE = '%PDF-';
const PDF_MIME_TYPES = new Set(['', 'application/pdf', 'application/x-pdf']);

/** Checks size, extension, MIME type and the actual file signature. */
export async function validatePdfFile(file: File): Promise<void> {
  if (file.size === 0) throw new AppError('FILE_EMPTY');
  if (file.size > LIMITS.fileBytes) throw new AppError('FILE_TOO_LARGE');
  if (!file.name.toLowerCase().endsWith('.pdf') || !PDF_MIME_TYPES.has(file.type)) {
    throw new AppError('NOT_PDF');
  }
  // The PDF specification allows some bytes before the header.
  const head = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
  if (!head.includes(PDF_SIGNATURE)) throw new AppError('NOT_PDF');
}
