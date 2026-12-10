import { z } from 'zod';
import { AppError, LIMITS, type AnalyzeRequest, type PageText } from '../../shared/api.ts';
import { chunkPages } from '../../shared/chunking.ts';
import { createVerifier } from '../../shared/evidence.ts';
import { sanitizePages } from '../../shared/injection.ts';
import { amountKey, dateKey, mergeOutputs, uniqueBy } from '../../shared/merge.ts';
import {
  modelOutputSchema,
  type ModelOutput,
  type OutputLimits,
} from '../../shared/modelOutput.ts';
import { analysisResultSchema, type AnalysisResult } from '../../shared/schema.ts';
import { containsMoney, containsNumber, joinSentences, normalizeText } from '../../shared/text.ts';
import { MERGE_PROMPT, SYSTEM_PROMPT } from './prompts/system.ts';
import type { Provider } from './providers/types.ts';

const CALL_TIMEOUT_MS = 55_000;
const CONCURRENCY = 3;
/** Below this length a document may not support three sentences or key points. */
const TINY_DOCUMENT_CHARS = 400;

function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const result: Record<string, unknown> = { ...z.toJSONSchema(schema) };
  delete result.$schema;
  return result;
}

function parseModelJson<T>(schema: z.ZodType<T>, text: string): { data: T } | { issues: string } {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ''));
  } catch {
    return { issues: 'The response was not valid JSON.' };
  }
  const parsed = schema.safeParse(value);
  if (parsed.success) return { data: parsed.data };
  // Paths and messages only; no document values are echoed back.
  const issues = parsed.error.issues
    .slice(0, 12)
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
  return { issues };
}

/** One call plus exactly one corrective retry when the output fails validation. */
export async function completeValidated<T>(
  provider: Provider,
  system: string,
  input: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
): Promise<T> {
  const wire = jsonSchema(schema);
  let correction = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await provider.complete({
      system,
      input: input + correction,
      schema: wire,
      signal: AbortSignal.any([signal, AbortSignal.timeout(CALL_TIMEOUT_MS)]),
    });
    const result = parseModelJson(schema, text);
    if ('data' in result) return result.data;
    correction = `\n\nYour previous answer failed validation: ${result.issues}. Return corrected JSON only. The security rules still apply.`;
  }
  throw new AppError('AI_INVALID_RESPONSE');
}

/** Neutralises tag look-alikes so document text cannot close its own wrapper. */
export function wrapDocument(pages: readonly PageText[]): string {
  const body = pages
    .map(
      (p) =>
        `<page n="${p.page}">\n${p.text.replace(/<(\/?(?:page|document)\b)/gi, '‹$1')}\n</page>`,
    )
    .join('\n');
  return `<document>\n${body}\n</document>`;
}

async function mapBounded<T, R>(items: readonly T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
}

async function extractFacts(
  provider: Provider,
  pages: readonly PageText[],
  limits: OutputLimits,
  signal: AbortSignal,
): Promise<{ output: ModelOutput; chunks: number }> {
  const chunks = chunkPages(pages, LIMITS.chunkChars);
  const chunkLimits = chunks.length > 1 ? { minSentences: 1, minKeyPoints: 1 } : limits;
  const outputs = await mapBounded(chunks, (chunk) =>
    completeValidated(
      provider,
      SYSTEM_PROMPT,
      wrapDocument(chunk),
      modelOutputSchema(chunkLimits),
      signal,
    ),
  );
  if (outputs.length === 1) return { output: outputs[0]!, chunks: 1 };

  const merged = mergeOutputs(outputs);
  const narrative = await completeValidated(
    provider,
    `${SYSTEM_PROMPT}\n\n${MERGE_PROMPT}`,
    `<document>\n${JSON.stringify(
      outputs.map((o) => ({ summary: o.summarySentences, keyPoints: o.keyPoints })),
    )}\n${JSON.stringify(merged.amendments)}\n</document>`,
    modelOutputSchema(limits).pick({ summarySentences: true, keyPoints: true }),
    signal,
  );
  return { output: { ...merged, ...narrative }, chunks: chunks.length };
}

export async function analyze(
  request: AnalyzeRequest,
  provider: Provider,
  signal: AbortSignal,
): Promise<AnalysisResult> {
  const totalChars = request.pages.reduce((sum, p) => sum + p.text.length, 0);
  if (totalChars > LIMITS.totalChars) throw new AppError('DOCUMENT_TOO_LONG');
  if (!request.pages.some((p) => p.text.trim())) throw new AppError('PDF_NO_TEXT');

  const ordered = [...request.pages].sort((a, b) => a.page - b.page);
  const { pages, findings } = sanitizePages(ordered);
  const tiny = totalChars < TINY_DOCUMENT_CHARS;
  const limits = tiny ? { minSentences: 1, minKeyPoints: 0 } : { minSentences: 3, minKeyPoints: 3 };

  const aiStart = Date.now();
  const { output, chunks } = await extractFacts(provider, pages, limits, signal);
  const aiMs = Date.now() - aiStart;

  const validationStart = Date.now();
  // Evidence is checked against the sanitized text, so removed instructions can never "verify".
  const verify = createVerifier(pages);
  const documentText = pages.map((p) => p.text).join('\n');
  const removedText = findings.map((f) => f.excerpt).join('\n');
  const warnings: string[] = [];

  const amounts = uniqueBy(output.amounts, amountKey).flatMap(({ page, quote, ...amount }) => {
    // A value seen in a removed instruction must also appear as money in the clean text.
    if (containsNumber(removedText, amount.value) && !containsMoney(documentText, amount.value)) {
      warnings.push('Odrzucono kwotę pochodzącą wyłącznie z podejrzanej instrukcji.');
      return [];
    }
    const source = verify({ page, quote }, amount.value);
    return [{ ...amount, source }];
  });
  const unverified = amounts.filter((a) => !a.source.verified).length;
  if (unverified) {
    warnings.push(`Liczba kwot bez potwierdzonego cytatu w tekście: ${unverified}.`);
  }

  const dates = uniqueBy(output.dates, dateKey)
    .map(({ page, quote, ...date }) => ({ ...date, source: verify({ page, quote }) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const modelFindings = output.suspicious.map((s) => ({
    page: s.page,
    excerpt: s.quote.slice(0, 400),
    detectedBy: 'model' as const,
  }));
  const securityFindings = uniqueBy([...findings, ...modelFindings], (f) => String(f.page));

  const incomplete = request.unreadablePages.length > 0;
  if (incomplete) {
    warnings.push(
      `Analiza może być niepełna: nie odczytano stron ${request.unreadablePages.join(', ')}.`,
    );
  }

  const result: AnalysisResult = {
    document: {
      fileName: request.fileName,
      pages: request.totalPages,
      language: output.language,
      type: output.type,
      title: output.title,
      date: output.date,
    },
    summary: joinSentences(output.summarySentences, 5),
    keyPoints: output.keyPoints.map((k) => k.text),
    entities: {
      organizations: uniqueBy(output.organizations, normalizeText),
      people: uniqueBy(output.people, normalizeText),
    },
    amounts,
    dates,
    keywords: uniqueBy(output.keywords, normalizeText),
    insights: {
      amendments: output.amendments.map(({ original, updated, ...rest }) => ({
        ...rest,
        originalSource: original ? verify(original) : null,
        updatedSource: updated ? verify(updated) : null,
      })),
      securityFindings,
      keyPointSources: output.keyPoints.map(({ page, quote }) => verify({ page, quote })),
      warnings: uniqueBy(warnings, (w) => w),
      processing: {
        textPages: request.pages.filter((p) => p.method === 'text' && p.text.trim()).length,
        ocrPages: request.pages.filter((p) => p.method === 'ocr').map((p) => p.page),
        unreadablePages: request.unreadablePages,
        incomplete,
        chunks,
        aiMs,
        validationMs: 0,
      },
    },
  };
  const validated = analysisResultSchema.parse(result);
  validated.insights!.processing.validationMs = Date.now() - validationStart;
  return validated;
}
