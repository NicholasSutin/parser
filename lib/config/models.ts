/**
 * Cloudflare Workers AI model registry.
 *
 * These ids are passed verbatim as the `model` field to the Workers AI
 * OpenAI-compatible endpoint (routed through AI Gateway). Add/adjust ids here as
 * Cloudflare publishes new models — see https://developers.cloudflare.com/workers-ai/models/.
 */
export const WORKERS_AI_MODELS = {
  glm: "@cf/zai-org/glm-5.2",
  kimi: "@cf/moonshotai/kimi-k2.6",
  gptOss120b: "@cf/openai/gpt-oss-120b",
} as const;

export type WorkersAiModelKey = keyof typeof WORKERS_AI_MODELS;

/** Default model for the advisory underwriting review. Override via CF_AIG_MODEL. */
export const DEFAULT_REVIEW_MODEL: string = WORKERS_AI_MODELS.gptOss120b;
