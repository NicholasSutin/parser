import {
  createHook,
  getWritable,
  FatalError,
  RetryableError,
} from "workflow";

import { createAdminClient } from "@/lib/supabase/admin";
import { createLlamaClient } from "@/lib/llama/client";
import {
  bankStatementJsonSchema,
  type BankStatement,
} from "@/lib/llama/bank-statement-schema";
import { deriveMetrics, type StatementMetrics } from "@/lib/underwriting/derive";
import { combineStatements, type AggregateMetrics } from "@/lib/underwriting/aggregate";
import { score, type ScorecardResult } from "@/lib/underwriting/scorecard";
import { aiReview, type AiReview } from "@/lib/ai/review";
import type { ProgressEvent } from "@/lib/underwriting/progress";

export type WorkflowFile = { path: string; name: string };

// ---------------------------------------------------------------------------
// Workflow orchestrator
// ---------------------------------------------------------------------------
export async function underwritingWorkflow(
  applicationId: string,
  userId: string,
  files: WorkflowFile[],
): Promise<ScorecardResult> {
  "use workflow";

  // 1. Fan out: extract + persist each statement (durable, retried per file).
  const perFile = await Promise.all(
    files.map((file) => extractStatement(applicationId, userId, file)),
  );

  // 2. Aggregate + 3. deterministic scorecard (source of truth).
  const { aggregate, scored } = await summarize(applicationId, perFile);

  // 4. Advisory AI second pass via Cloudflare AI Gateway.
  const review = await aiReviewStep(applicationId, aggregate, scored);

  // 5. Human-in-the-loop for borderline (REFER) or AI/rules disagreement.
  let final = scored;
  if (scored.decision === "REFER" || !review.agreesWithRules) {
    const hook = createHook<{ approved: boolean; reviewer: string }>({
      token: `approval-${applicationId}`,
    });
    await markAwaitingReview(applicationId);
    const { approved, reviewer } = await hook; // suspends until resumed
    final = await applyUnderwriterDecision(
      applicationId,
      approved,
      reviewer,
      scored,
      aggregate,
    );
  }

  // 6. Persist the final decision + offer.
  await finalize(applicationId, final);
  return final;
}

// ---------------------------------------------------------------------------
// Steps (full Node.js access — all I/O lives here)
// ---------------------------------------------------------------------------

async function extractStatement(
  applicationId: string,
  userId: string,
  file: WorkflowFile,
): Promise<StatementMetrics> {
  "use step";

  await writeProgress({
    step: file.name,
    status: "running",
    message: `Extracting ${file.name}…`,
    at: Date.now(),
  });

  const admin = createAdminClient();
  const { data: blob, error } = await admin.storage
    .from("statements")
    .download(file.path);
  if (error || !blob) {
    throw new RetryableError(`Could not download ${file.name}: ${error?.message ?? "no data"}`);
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const llama = createLlamaClient();

  // Upload → extract (LlamaExtract) → poll to completion.
  const uploaded = await llama.files.create({
    file: new File([buffer], file.name),
    purpose: "extract",
  });

  let job = await llama.extract.create({
    file_input: uploaded.id,
    configuration: {
      data_schema: bankStatementJsonSchema,
      extraction_target: "per_doc",
      tier: "agentic",
      cite_sources: true,
      confidence_scores: true,
    },
  });

  const terminal = ["COMPLETED", "FAILED", "CANCELLED"];
  let tries = 0;
  while (!terminal.includes(job.status)) {
    await sleepMs(2500);
    if (++tries > 120) throw new RetryableError(`Extraction timed out for ${file.name}`);
    job = await llama.extract.get(job.id);
  }
  if (job.status !== "COMPLETED" || !job.extract_result) {
    throw new FatalError(`Extraction ${job.status} for ${file.name}`);
  }

  // per_doc → a single object conforming to our schema.
  const extracted = job.extract_result as unknown as BankStatement;
  const metrics = deriveMetrics(file.name, extracted);

  await admin.from("statements").insert({
    application_id: applicationId,
    user_id: userId,
    file_name: file.name,
    storage_path: file.path,
    llama_job_id: job.id,
    bank_name: metrics.bankName,
    account_last4: metrics.accountLast4,
    period_start: asDate(metrics.periodStart),
    period_end: asDate(metrics.periodEnd),
    beginning_balance: metrics.beginningBalance,
    ending_balance: metrics.endingBalance,
    average_daily_balance: metrics.averageDailyBalance,
    total_deposits: metrics.totalDeposits,
    deposit_count: metrics.depositCount,
    total_withdrawals: metrics.totalWithdrawals,
    withdrawal_count: metrics.withdrawalCount,
    nsf_count: metrics.nsfCount,
    nsf_fees: metrics.nsfFees,
    overdraft_count: metrics.overdraftCount,
    days_negative: metrics.daysNegative,
    metrics: extracted,
  });

  await writeProgress({
    step: file.name,
    status: "done",
    message: `${file.name}: ${metrics.nsfCount} NSF(s), ${money(metrics.totalDeposits)} deposits`,
    at: Date.now(),
    data: metrics,
  });

  return metrics;
}

async function summarize(
  applicationId: string,
  perFile: StatementMetrics[],
): Promise<{ aggregate: AggregateMetrics; scored: ScorecardResult }> {
  "use step";

  await writeProgress({
    step: "Scoring",
    status: "running",
    message: "Aggregating metrics and scoring…",
    at: Date.now(),
  });

  const aggregate = combineStatements(perFile);
  const scored = score(aggregate);

  const admin = createAdminClient();
  await admin
    .from("applications")
    .update({
      aggregate_metrics: aggregate,
      score: scored.score,
      decision: scored.decision,
      max_offer: scored.maxOffer,
      updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  await writeProgress({
    step: "Scoring",
    status: "done",
    message: `Score ${scored.score} → ${scored.decision}`,
    at: Date.now(),
    data: { aggregate, scored },
  });

  return { aggregate, scored };
}

async function aiReviewStep(
  applicationId: string,
  aggregate: AggregateMetrics,
  scored: ScorecardResult,
): Promise<AiReview> {
  "use step";

  await writeProgress({
    step: "AI review",
    status: "running",
    message: "Running AI second-pass review (Cloudflare AI Gateway)…",
    at: Date.now(),
  });

  const review = await aiReview(aggregate, scored);

  const admin = createAdminClient();
  await admin
    .from("applications")
    .update({ ai_review: review, updated_at: new Date().toISOString() })
    .eq("id", applicationId);

  await writeProgress({
    step: "AI review",
    status: "done",
    message: review.skipped
      ? "AI review skipped (gateway not configured)."
      : review.agreesWithRules
        ? "AI concurs with the scorecard."
        : "AI flagged a disagreement — routing to human review.",
    at: Date.now(),
    data: review,
  });

  return review;
}

async function markAwaitingReview(applicationId: string): Promise<void> {
  "use step";
  const admin = createAdminClient();
  await admin
    .from("applications")
    .update({ status: "REFER", updated_at: new Date().toISOString() })
    .eq("id", applicationId);

  await writeProgress({
    step: "Underwriter review",
    status: "awaiting",
    message: "Awaiting underwriter approval…",
    at: Date.now(),
  });
}

async function applyUnderwriterDecision(
  applicationId: string,
  approved: boolean,
  reviewer: string,
  scored: ScorecardResult,
  aggregate: AggregateMetrics,
): Promise<ScorecardResult> {
  "use step";

  const decision = approved ? "APPROVE" : "DECLINE";
  const maxOffer = approved
    ? Math.round((aggregate.avgMonthlyDeposits * (scored.score / 100)) / 1000) * 1000
    : 0;
  const reasons = [
    ...scored.reasons,
    `Underwriter ${approved ? "approved" : "declined"} (${reviewer}).`,
  ];

  await writeProgress({
    step: "Underwriter review",
    status: "done",
    message: `Underwriter ${approved ? "approved" : "declined"}.`,
    at: Date.now(),
  });

  return { score: scored.score, decision, reasons, maxOffer };
}

async function finalize(
  applicationId: string,
  final: ScorecardResult,
): Promise<void> {
  "use step";

  const status =
    final.decision === "APPROVE"
      ? "APPROVED"
      : final.decision === "DECLINE"
        ? "DECLINED"
        : "REFER";

  const admin = createAdminClient();
  await admin
    .from("applications")
    .update({
      status,
      decision: final.decision,
      score: final.score,
      max_offer: final.maxOffer,
      decision_reasons: final.reasons,
      updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  await writeProgress({
    step: "Decision",
    status: "done",
    message:
      final.decision === "APPROVE"
        ? `Approved — offer up to ${money(final.maxOffer)}.`
        : final.decision === "DECLINE"
          ? "Declined."
          : "Referred.",
    at: Date.now(),
    data: final,
  });
}

// ---------------------------------------------------------------------------
// Helpers (plain functions, run within the calling step's context)
// ---------------------------------------------------------------------------

async function writeProgress(event: ProgressEvent): Promise<void> {
  // NDJSON: one JSON object per line so the client can split + parse reliably.
  const writer = getWritable<string>().getWriter();
  try {
    await writer.write(`${JSON.stringify(event)}\n`);
  } finally {
    writer.releaseLock();
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asDate(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function money(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}
