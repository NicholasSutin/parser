import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

import { config, isAiGatewayConfigured } from "@/lib/config";

/**
 * Language model = **Cloudflare Workers AI**, routed through **AI Gateway**.
 *
 * Workers AI exposes an OpenAI-compatible API, so we point the AI SDK's
 * openai-compatible provider at the gateway's workers-ai endpoint:
 *
 *   https://gateway.ai.cloudflare.com/v1/{accountId}/{gateway}/workers-ai/v1
 *
 * Auth is a Cloudflare API token (Workers AI run permission) in the standard
 * `Authorization` bearer; an authenticated gateway additionally needs
 * `cf-aig-authorization`. Models are Cloudflare ids like `@cf/openai/gpt-oss-120b`.
 *
 * Returns `null` when unconfigured so the advisory review degrades to a no-op.
 */
export function getReviewModel(): LanguageModel | null {
  if (!isAiGatewayConfigured()) return null;

  const { accountId, gateway, apiToken, aigToken, model } = config.aiGateway;

  const provider = createOpenAICompatible({
    name: "cloudflare-workers-ai",
    baseURL: `https://gateway.ai.cloudflare.com/v1/${accountId}/${gateway}/workers-ai/v1`,
    apiKey: apiToken,
    headers: aigToken ? { "cf-aig-authorization": `Bearer ${aigToken}` } : undefined,
  });

  return provider(model);
}
