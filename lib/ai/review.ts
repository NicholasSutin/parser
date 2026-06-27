import { generateObject } from "ai";
import { z } from "zod";

import { getReviewModel } from "@/lib/ai/gateway";
import type { AggregateMetrics } from "@/lib/underwriting/aggregate";
import type { ScorecardResult } from "@/lib/underwriting/scorecard";

export const AiReviewSchema = z.object({
  narrative: z
    .string()
    .describe("2–4 sentence plain-English risk narrative for an underwriter."),
  riskFlags: z
    .array(z.string())
    .describe("Short risk flags worth a human's attention (empty if none)."),
  agreesWithRules: z
    .boolean()
    .describe("Whether the AI concurs with the deterministic scorecard decision."),
  notes: z
    .string()
    .describe("Any caveats, data-quality concerns, or rationale for disagreement."),
});

export type AiReview = z.infer<typeof AiReviewSchema> & { skipped?: boolean };

/**
 * Advisory second-pass review. The deterministic scorecard remains the source
 * of truth — this only adds a narrative and flags disagreement for the human
 * reviewer. Degrades to a no-op when the gateway model isn't configured.
 */
export async function aiReview(
  agg: AggregateMetrics,
  scored: ScorecardResult,
): Promise<AiReview> {
  const model = getReviewModel();
  if (!model) {
    return {
      narrative: "AI review skipped — Cloudflare AI Gateway is not configured.",
      riskFlags: [],
      agreesWithRules: true,
      notes:
        "Set CLOUDFLARE_ACCOUNT_ID, CF_AIG_GATEWAY and CLOUDFLARE_API_TOKEN to enable.",
      skipped: true,
    };
  }

  try {
    const { object } = await generateObject({
      model,
      schema: AiReviewSchema,
      system:
        "You are a credit risk analyst reviewing a small-business cash-flow underwriting decision. " +
        "The deterministic rules scorecard is authoritative; your job is to add a concise narrative " +
        "and surface anything a human reviewer should double-check. Do not propose a different decision " +
        "unless you have a concrete, evidence-based concern.",
      prompt:
        `Aggregate metrics across ${agg.statementCount} statement(s):\n` +
        JSON.stringify(agg, null, 2) +
        `\n\nRules scorecard result:\n` +
        JSON.stringify(scored, null, 2) +
        `\n\nWrite the risk narrative, list any risk flags, state whether you agree with the rules ` +
        `decision (${scored.decision}), and add notes.`,
    });

    return object;
  } catch (e) {
    // Some Workers AI models don't support structured output / can be flaky.
    // The review is advisory — never fail the workflow over it.
    return {
      narrative: "AI review unavailable — the model call failed.",
      riskFlags: [],
      agreesWithRules: true,
      notes: e instanceof Error ? e.message : "Unknown error during AI review.",
      skipped: true,
    };
  }
}
