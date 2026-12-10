import { z } from 'zod';
import {
  AMOUNT_CATEGORIES,
  AMOUNT_STATUSES,
  DATE_CATEGORIES,
  DOCUMENT_TYPES,
  FREQUENCIES,
  TAX_BASES,
  currencyCode,
  isoDate,
  languageCode,
} from './schema.ts';

const cite = { page: z.number().int().positive(), quote: z.string() };
const citation = z.object(cite).nullable();

export interface OutputLimits {
  /** Very short documents may not contain three sentences or points worth of facts. */
  minSentences: number;
  minKeyPoints: number;
}

/**
 * What the model must return. Stricter than the public schema: the summary is a
 * list of sentences so the 3-5 rule can be enforced without guessing where
 * Polish abbreviations ("sp. z o.o.") end a sentence.
 */
export function modelOutputSchema(limits: OutputLimits) {
  return z.object({
    language: languageCode,
    type: z.enum(DOCUMENT_TYPES),
    title: z.string().nullable(),
    date: isoDate.nullable(),
    summarySentences: z.array(z.string().min(1)).min(limits.minSentences).max(5),
    keyPoints: z
      .array(z.object({ text: z.string().min(1), ...cite }))
      .min(limits.minKeyPoints)
      .max(7),
    organizations: z.array(z.string()),
    people: z.array(z.string()),
    amounts: z.array(
      z.object({
        value: z.number().finite(),
        currency: currencyCode,
        context: z.string().min(1),
        category: z.enum(AMOUNT_CATEGORIES),
        taxBasis: z.enum(TAX_BASES),
        frequency: z.enum(FREQUENCIES),
        status: z.enum(AMOUNT_STATUSES),
        effectiveDate: isoDate.nullable(),
        ...cite,
      }),
    ),
    dates: z.array(
      z.object({
        date: isoDate,
        context: z.string().min(1),
        category: z.enum(DATE_CATEGORIES),
        ...cite,
      }),
    ),
    keywords: z.array(z.string()),
    amendments: z.array(
      z.object({
        kind: z.enum(['amendment', 'inconsistency']),
        subject: z.string().min(1),
        originalValue: z.string().nullable(),
        updatedValue: z.string().nullable(),
        effectiveDate: isoDate.nullable(),
        original: citation,
        updated: citation,
        explanation: z.string(),
      }),
    ),
    suspicious: z.array(z.object(cite)),
  });
}

export type ModelOutput = z.infer<ReturnType<typeof modelOutputSchema>>;
