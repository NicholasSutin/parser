import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import type { AggregateMetrics } from "@/lib/underwriting/aggregate";
import { estimateFunding, type ScorecardResult } from "@/lib/underwriting/scorecard";

/**
 * POST /api/applications/[id]/decision
 * Human-in-the-loop: an underwriter approves/declines a REFER application. The
 * decision is applied directly to the application row (no durable workflow to
 * resume — the pipeline left the application in REFER state for review).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError || !claims?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: app, error: lookupError } = await supabase
    .from("applications")
    .select("id, status, score, aggregate_metrics, decision_reasons")
    .eq("id", id)
    .single();
  if (lookupError || !app) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }
  if (app.status !== "REFER") {
    return NextResponse.json(
      { error: `Application is not awaiting review (status: ${app.status}).` },
      { status: 409 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const approved = Boolean(body?.approved);
  const reviewer =
    (typeof body?.reviewer === "string" && body.reviewer) ||
    (claims.claims.email as string) ||
    "underwriter";

  const aggregate = app.aggregate_metrics as AggregateMetrics | null;
  const scoreValue = typeof app.score === "number" ? app.score : 0;
  const avgMonthlyDeposits = aggregate?.avgMonthlyDeposits ?? 0;

  const decision: ScorecardResult["decision"] = approved ? "APPROVE" : "DECLINE";
  const maxOffer = approved
    ? Math.round((avgMonthlyDeposits * (scoreValue / 100)) / 1000) * 1000
    : 0;
  const reasons = [
    ...(Array.isArray(app.decision_reasons) ? (app.decision_reasons as string[]) : []),
    `Underwriter ${approved ? "approved" : "declined"} (${reviewer}).`,
  ];

  const { error: updateError } = await supabase
    .from("applications")
    .update({
      status: approved ? "APPROVED" : "DECLINED",
      decision,
      max_offer: maxOffer,
      decision_reasons: reasons,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    decision,
    score: scoreValue,
    maxOffer,
    reasons,
    fundingEstimate: aggregate
      ? estimateFunding(aggregate)
      : { low: 0, typical: 0, high: 0 },
  } satisfies { ok: true } & ScorecardResult);
}
