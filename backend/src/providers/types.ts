export interface CompletionRequest {
  system: string;
  input: string;
  schema: Record<string, unknown>;
  signal: AbortSignal;
}

/** A provider returns raw JSON text; validation happens in the pipeline. */
export interface Provider {
  complete(request: CompletionRequest): Promise<string>;
}

export interface ProviderEnv {
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  AI_API_KEY?: string;
  AI_BASE_URL?: string;
  /** Comma-separated Gemini models to try when the main one is overloaded. */
  AI_FALLBACK_MODELS?: string;
}
