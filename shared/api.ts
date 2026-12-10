import { z } from 'zod';

export const LIMITS = {
  fileBytes: 10 * 1024 * 1024,
  pages: 150,
  /** Total extracted characters accepted by the backend; larger requests are refused, never cut. */
  totalChars: 400_000,
  chunkChars: 60_000,
  requestBytes: 1_500_000,
} as const;

export const pageSchema = z.object({
  page: z.number().int().positive(),
  text: z.string(),
  method: z.enum(['text', 'ocr']),
});

export const analyzeRequestSchema = z
  .object({
    fileName: z.string().min(1).max(255),
    totalPages: z.number().int().positive().max(LIMITS.pages),
    pages: z.array(pageSchema).min(1).max(LIMITS.pages),
    unreadablePages: z.array(z.number().int().positive()).max(LIMITS.pages),
    consent: z.literal(true),
  })
  .strict()
  .refine((r) => r.pages.every((p) => p.page <= r.totalPages), 'Page number out of range')
  .refine((r) => new Set(r.pages.map((p) => p.page)).size === r.pages.length, 'Duplicate page');

export type PageText = z.infer<typeof pageSchema>;
export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

export const ERROR_MESSAGES = {
  NOT_PDF: 'To nie jest plik PDF. Wybierz dokument w formacie PDF.',
  FILE_TOO_LARGE: 'Plik jest większy niż 10 MB.',
  FILE_EMPTY: 'Plik jest pusty.',
  PDF_ENCRYPTED: 'Plik PDF jest zabezpieczony hasłem. Usuń hasło i spróbuj ponownie.',
  PDF_CORRUPT: 'Nie udało się odczytać pliku. Może być uszkodzony.',
  PDF_NO_TEXT: 'Nie udało się odczytać żadnego tekstu z dokumentu, także metodą OCR.',
  DOCUMENT_TOO_LONG: 'Dokument jest zbyt długi do analizy (limit 150 stron i 400 000 znaków).',
  BAD_REQUEST: 'Serwer odrzucił żądanie jako nieprawidłowe.',
  FORBIDDEN_ORIGIN: 'Ta strona nie ma uprawnień do korzystania z usługi analizy.',
  RATE_LIMITED: 'Zbyt wiele żądań. Odczekaj minutę i spróbuj ponownie.',
  AI_TIMEOUT: 'Analiza AI trwała zbyt długo. Spróbuj ponownie.',
  AI_UNAVAILABLE: 'Usługa AI jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
  AI_INVALID_RESPONSE: 'AI dwukrotnie zwróciła nieprawidłową odpowiedź. Spróbuj ponownie.',
  NOT_CONFIGURED: 'Usługa analizy nie jest skonfigurowana.',
  NETWORK: 'Brak połączenia z usługą analizy. Sprawdź internet i spróbuj ponownie.',
  UNKNOWN: 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie.',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export const isErrorCode = (code: unknown): code is ErrorCode =>
  typeof code === 'string' && Object.hasOwn(ERROR_MESSAGES, code);

export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
  }
}
