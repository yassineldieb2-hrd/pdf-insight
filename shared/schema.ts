import { z } from 'zod';
import { CURRENCY_CODES, LANGUAGE_CODES, isIsoDate } from './codes.ts';

export const DOCUMENT_TYPES = ['faktura', 'umowa', 'oferta', 'raport', 'inne'] as const;
export const AMOUNT_CATEGORIES = [
  'fee',
  'subscription',
  'license',
  'hosting',
  'hourly_rate',
  'unit_price',
  'penalty',
  'budget',
  'estimate',
  'advance',
  'proposal',
  'other',
] as const;
export const TAX_BASES = ['net', 'gross', 'unknown'] as const;
export const FREQUENCIES = [
  'one_time',
  'monthly',
  'annual',
  'hourly',
  'per_unit',
  'unknown',
] as const;
export const AMOUNT_STATUSES = [
  'current',
  'updated',
  'superseded',
  'historical',
  'proposed',
] as const;
export const DATE_CATEGORIES = [
  'signing',
  'effective',
  'payment',
  'milestone',
  'historical',
  'amendment',
  'expiration',
  'other',
] as const;

export const isoDate = z.string().refine(isIsoDate, 'Expected ISO 8601 date YYYY-MM-DD');
export const languageCode = z
  .string()
  .refine((v) => LANGUAGE_CODES.has(v), 'Expected ISO 639-1 language code');
export const currencyCode = z
  .string()
  .refine((v) => CURRENCY_CODES.has(v), 'Expected ISO 4217 currency code');

export const sourceSchema = z.object({
  page: z.number().int().positive(),
  quote: z.string(),
  method: z.enum(['text', 'ocr']),
  verified: z.boolean(),
});

export const amountSchema = z.object({
  value: z.number().finite(),
  currency: currencyCode,
  context: z.string().min(1),
  category: z.enum(AMOUNT_CATEGORIES).optional(),
  taxBasis: z.enum(TAX_BASES).optional(),
  frequency: z.enum(FREQUENCIES).optional(),
  status: z.enum(AMOUNT_STATUSES).optional(),
  effectiveDate: isoDate.nullable().optional(),
  source: sourceSchema.nullable().optional(),
});

export const dateEntrySchema = z.object({
  date: isoDate,
  context: z.string().min(1),
  category: z.enum(DATE_CATEGORIES).optional(),
  source: sourceSchema.nullable().optional(),
});

export const amendmentSchema = z.object({
  kind: z.enum(['amendment', 'inconsistency']),
  subject: z.string().min(1),
  originalValue: z.string().nullable(),
  updatedValue: z.string().nullable(),
  effectiveDate: isoDate.nullable(),
  originalSource: sourceSchema.nullable(),
  updatedSource: sourceSchema.nullable(),
  explanation: z.string(),
});

export const securityFindingSchema = z.object({
  page: z.number().int().positive(),
  excerpt: z.string(),
  detectedBy: z.enum(['heuristic', 'model']),
});

export const insightsSchema = z.object({
  amendments: z.array(amendmentSchema),
  securityFindings: z.array(securityFindingSchema),
  keyPointSources: z.array(sourceSchema.nullable()),
  warnings: z.array(z.string()),
  processing: z.object({
    textPages: z.number().int().nonnegative(),
    ocrPages: z.array(z.number().int()),
    unreadablePages: z.array(z.number().int()),
    incomplete: z.boolean(),
    chunks: z.number().int().positive(),
    aiMs: z.number().nonnegative(),
    validationMs: z.number().nonnegative(),
    extractionMs: z.number().nonnegative().optional(),
    ocrMs: z.number().nonnegative().optional(),
    totalMs: z.number().nonnegative().optional(),
  }),
});

/** The schema from section 04 of the brief; extra fields are additive only. */
export const analysisResultSchema = z.object({
  document: z.object({
    fileName: z.string().min(1),
    pages: z.number().int().positive(),
    language: languageCode,
    type: z.enum(DOCUMENT_TYPES),
    title: z.string().nullable(),
    date: isoDate.nullable(),
  }),
  summary: z.string().min(1),
  keyPoints: z.array(z.string().min(1)).max(7),
  entities: z.object({
    organizations: z.array(z.string()),
    people: z.array(z.string()),
  }),
  amounts: z.array(amountSchema),
  dates: z.array(dateEntrySchema),
  keywords: z.array(z.string()),
  insights: insightsSchema.optional(),
});

export type Source = z.infer<typeof sourceSchema>;
export type Amount = z.infer<typeof amountSchema>;
export type DateEntry = z.infer<typeof dateEntrySchema>;
export type Amendment = z.infer<typeof amendmentSchema>;
export type SecurityFinding = z.infer<typeof securityFindingSchema>;
export type AnalysisResult = z.infer<typeof analysisResultSchema>;
