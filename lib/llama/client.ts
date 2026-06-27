import LlamaCloud from "@llamaindex/llama-cloud";

import { config } from "@/lib/config";

/**
 * LlamaCloud client (LlamaParse + LlamaExtract). `LLAMA_CLOUD_API_KEY` is a
 * server-only secret — only import this in Workflow steps / server code, never
 * in the browser.
 */
export function createLlamaClient() {
  const apiKey = config.llama.apiKey;
  if (!apiKey) {
    throw new Error("Missing LLAMA_CLOUD_API_KEY.");
  }
  return new LlamaCloud({ apiKey });
}
