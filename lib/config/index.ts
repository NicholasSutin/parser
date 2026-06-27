import { DEFAULT_REVIEW_MODEL } from "@/lib/config/models";

/**
 * Centralized, server-only configuration. Read all environment variables here
 * (not scattered across the codebase) so credentials and model selection live
 * in one auditable place.
 *
 * Do NOT import this into Client Components — it exposes secrets.
 */

export const config = {
  llama: {
    /** LlamaCloud (LlamaParse + LlamaExtract). */
    apiKey: process.env.LLAMA_CLOUD_API_KEY,
  },

  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    /** Service-role key for Workflow steps (bypasses RLS — set user_id explicitly). */
    secretKey: process.env.SUPABASE_SECRET_KEY ?? process.env.secret_supabase_key,
  },

  /**
   * Cloudflare AI Gateway → Workers AI (OpenAI-compatible).
   * Endpoint: https://gateway.ai.cloudflare.com/v1/{accountId}/{gateway}/workers-ai/v1
   */
  aiGateway: {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    gateway: process.env.CF_AIG_GATEWAY,
    /** Cloudflare API token with Workers AI run permission (the `Authorization` bearer). */
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
    /** Optional gateway auth token (`cf-aig-authorization`), only for authenticated gateways. */
    aigToken: process.env.CF_AIG_TOKEN,
    /** Workers AI model id, e.g. @cf/openai/gpt-oss-120b. */
    model: process.env.CF_AIG_MODEL ?? DEFAULT_REVIEW_MODEL,
  },
} as const;

/** True when the AI Gateway review pass has everything it needs. */
export function isAiGatewayConfigured(): boolean {
  const { accountId, gateway, apiToken } = config.aiGateway;
  return Boolean(accountId && gateway && apiToken);
}
