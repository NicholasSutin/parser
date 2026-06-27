import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createLlamaClient } from "@/lib/llama/client";
import {
  bankStatementJsonSchema,
  type BankStatement,
} from "@/lib/llama/bank-statement-schema";
import { deriveMetrics, type StatementMetrics } from "@/lib/underwriting/derive";
import { combineStatements } from "@/lib/underwriting/aggregate";
import { score } from "@/lib/underwriting/scorecard";
import { aiReview } from "@/lib/ai/review";
import type { ProgressEvent } from "@/lib/underwriting/progress";

export type UnderwritingFile = { path: string; name: string };
export type Emit = (event: ProgressEvent) => void | Promise<void>;

const TERMINAL = ["COMPLETED", "FAILED", "CANCELLED"];

function money(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

function asDate(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/**
 * Extract one statement: download from Storage → LlamaExtract → derive metrics →
 * persist a `statements` row. Emits progress as it goes.
 */
async function extractOne(
  admin: ReturnType<typeof createAdminClient>,
  applicationId: string,
  userId: string,
  file: UnderwritingFile,
  emit: Emit,
): Promise<StatementMetrics> {
  await emit({
    step: file.name,
    status: "running",
    message: `Extracting ${file.name}…`,
    at: Date.now(),
  });

  const { data: blob, error } = await admin.storage
    .from("statements")
    .download(file.path);
  if (error || !blob) {
    throw new Error(`Could not download ${file.name}: ${error?.message ?? "no data"}`);
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const llama = createLlamaClient();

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

  let tries = 0;
  while (!TERMINAL.includes(job.status)) {
    await new Promise((r) => setTimeout(r, 2500));
    if (++tries > 120) throw new Error(`Extraction timed out for ${file.name}`);
    job = await llama.extract.get(job.id);
  }
  if (job.status !== "COMPLETED" || !job.extract_result) {
    throw new Error(`Extraction ${job.status} for ${file.name}`);
  }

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

  await emit({
    step: file.name,
    status: "done",
    message: `${file.name}: ${metrics.nsfCount} NSF(s), ${money(metrics.totalDeposits)} deposits`,
    at: Date.now(),
    data: metrics,
  });

  return metrics;
}

/**
 * Run the full underwriting pipeline for an application, emitting progress.
 *
 * Replaces the durable workflow with a plain async pipeline (no Workflow DevKit).
 * Borderline (REFER) applications stop here with status REFER; an underwriter
 * finalizes them later via the decision route — i.e. human-in-the-loop is modeled
 * as Supabase state, not a suspended function.
 */
export async function runUnderwriting(
  applicationId: string,
  userId: string,
  files: UnderwritingFile[],
  emit: Emit,
): Promise<void> {
  const admin = createAdminClient();

  // 1. Extract every statement (in parallel).
  const perFile = await Promise.all(
    files.map((file) => extractOne(admin, applicationId, userId, file, emit)),
  );

  // 2. Aggregate + deterministic scorecard (source of truth).
  await emit({
    step: "Scoring",
    status: "running",
    message: "Aggregating metrics and scoring…",
    at: Date.now(),
  });
  const aggregate = combineStatements(perFile);
  const scored = score(aggregate);
  await admin
    .from("applications")
    .update({
      aggregate_metrics: aggregate,
      score: scored.score,
      decision: scored.decision,
      max_offer: scored.maxOffer,
      decision_reasons: scored.reasons,
      updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId);
  await emit({
    step: "Scoring",
    status: "done",
    message: `Score ${scored.score} → ${scored.decision}`,
    at: Date.now(),
    data: { aggregate, scored },
  });

  // 3. Advisory AI second pass via Cloudflare AI Gateway.
  await emit({
    step: "AI review",
    status: "running",
    message: "Running AI second-pass review (Cloudflare AI Gateway)…",
    at: Date.now(),
  });
  const review = await aiReview(aggregate, scored);
  await admin
    .from("applications")
    .update({ ai_review: review, updated_at: new Date().toISOString() })
    .eq("id", applicationId);
  await emit({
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

  // 4. Human-in-the-loop for REFER or AI/rules disagreement.
  if (scored.decision === "REFER" || !review.agreesWithRules) {
    await admin
      .from("applications")
      .update({ status: "REFER", updated_at: new Date().toISOString() })
      .eq("id", applicationId);
    await emit({
      step: "Underwriter review",
      status: "awaiting",
      message: "Awaiting underwriter approval…",
      at: Date.now(),
    });
    return;
  }

  // 5. Auto-finalize APPROVE / DECLINE.
  const status = scored.decision === "APPROVE" ? "APPROVED" : "DECLINED";
  await admin
    .from("applications")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", applicationId);
  await emit({
    step: "Decision",
    status: "done",
    message:
      scored.decision === "APPROVE"
        ? `Approved — offer up to ${money(scored.maxOffer)}.`
        : "Declined.",
    at: Date.now(),
    data: scored,
  });
}
