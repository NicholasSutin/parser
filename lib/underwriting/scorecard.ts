import type { AggregateMetrics } from "@/lib/underwriting/aggregate";

export type Decision = "APPROVE" | "REFER" | "DECLINE";

/**
 * Market-typical funding a business with this cash flow commonly receives,
 * independent of our own approve/decline. SMB cash-advance funding is usually
 * sized as a multiple of monthly revenue (gross deposits), discounted for
 * cash-flow red flags.
 */
export type FundingEstimate = {
  low: number;
  typical: number; // the "commonly seen" amount
  high: number;
};

export type ScorecardResult = {
  score: number; // 0–100, higher = lower risk
  decision: Decision;
  reasons: string[]; // adverse-action / referral reasons, plain English
  maxOffer: number; // 0 when declined
  fundingEstimate: FundingEstimate; // what's typical for this profile in the market
};

/**
 * Estimate the funding range a business with this cash flow commonly qualifies
 * for across SMB lenders — roughly 0.5×–1.5× average monthly deposits, discounted
 * for NSFs and negative-balance days. This is a market benchmark, not our offer.
 */
export function estimateFunding(agg: AggregateMetrics): FundingEstimate {
  const monthly = agg.avgMonthlyDeposits;
  if (monthly <= 0) return { low: 0, typical: 0, high: 0 };

  const nsfPenalty = Math.min(agg.totalNsfCount * 0.05, 0.4);
  const negPenalty = Math.min(agg.totalDaysNegative * 0.02, 0.2);
  const risk = clamp(1 - nsfPenalty - negPenalty, 0.3, 1);

  const round = (n: number) => Math.round(n / 1000) * 1000;
  return {
    low: round(monthly * 0.5 * risk),
    typical: round(monthly * 1.0 * risk),
    high: round(monthly * 1.5 * risk),
  };
}

/**
 * Deterministic SMB lending scorecard — the source of truth for the decision.
 *
 * Start at 100 and deduct for risk signals; hard knock-outs force a DECLINE.
 * Tunable thresholds live here so the rules are auditable and every deduction
 * produces an explicit reason (usable as adverse-action language).
 */
export function score(agg: AggregateMetrics): ScorecardResult {
  const reasons: string[] = [];
  let points = 100;

  const avgDeposits = agg.avgMonthlyDeposits;
  const adb = agg.averageDailyBalance ?? 0;
  const monthlyNsf =
    agg.statementCount > 0 ? agg.totalNsfCount / agg.statementCount : agg.totalNsfCount;
  const fundingEstimate = estimateFunding(agg);

  // --- Hard knock-outs (immediate DECLINE) ---
  if (agg.statementCount === 0) {
    return {
      score: 0,
      decision: "DECLINE",
      reasons: ["No statements could be processed."],
      maxOffer: 0,
      fundingEstimate,
    };
  }
  if (agg.totalNsfCount >= 10) {
    return {
      score: 20,
      decision: "DECLINE",
      reasons: [`Excessive NSF activity (${agg.totalNsfCount} NSFs across the period).`],
      maxOffer: 0,
      fundingEstimate,
    };
  }
  if (avgDeposits < 5000) {
    return {
      score: 30,
      decision: "DECLINE",
      reasons: [`Insufficient deposit volume (avg ${money(avgDeposits)}/mo, minimum $5,000).`],
      maxOffer: 0,
      fundingEstimate,
    };
  }

  // --- NSF / returned items ---
  if (monthlyNsf > 3) {
    points -= 25;
    reasons.push(`High NSF frequency (~${monthlyNsf.toFixed(1)} NSFs/mo).`);
  } else if (monthlyNsf > 1) {
    points -= 12;
    reasons.push(`Some NSF activity (~${monthlyNsf.toFixed(1)} NSFs/mo).`);
  }

  // --- Negative days ---
  if (agg.totalDaysNegative > 5) {
    points -= 20;
    reasons.push(`Frequent negative balances (${agg.totalDaysNegative} days negative).`);
  } else if (agg.totalDaysNegative > 0) {
    points -= 8;
    reasons.push(`Occasional negative balances (${agg.totalDaysNegative} days).`);
  }

  // --- Average daily balance vs. deposit volume (liquidity cushion) ---
  if (adb < avgDeposits * 0.05) {
    points -= 15;
    reasons.push(`Thin balance cushion (avg daily balance ${money(adb)}).`);
  }

  // --- Overdrafts ---
  if (agg.totalOverdraftCount > 3) {
    points -= 10;
    reasons.push(`Repeated overdrafts (${agg.totalOverdraftCount}).`);
  }

  // --- Deposit consistency (more statements = more confidence) ---
  if (agg.statementCount < 3) {
    points -= 8;
    reasons.push(`Limited history (${agg.statementCount} statement(s); 3+ preferred).`);
  }

  const finalScore = clamp(points, 0, 100);
  const decision: Decision =
    finalScore >= 70 ? "APPROVE" : finalScore >= 50 ? "REFER" : "DECLINE";

  // Offer: a fraction of monthly deposits, scaled by score. 0 unless approved.
  const maxOffer =
    decision === "APPROVE" ? Math.round((avgDeposits * (finalScore / 100)) / 1000) * 1000 : 0;

  if (reasons.length === 0) reasons.push("Strong, consistent cash flow with minimal risk flags.");

  return { score: finalScore, decision, reasons, maxOffer, fundingEstimate };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
