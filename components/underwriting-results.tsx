"use client";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StatementMetrics } from "@/lib/underwriting/derive";
import type { AggregateMetrics } from "@/lib/underwriting/aggregate";
import type { Decision, ScorecardResult } from "@/lib/underwriting/scorecard";

export type ReviewView = {
  narrative: string;
  riskFlags: string[];
  agreesWithRules: boolean;
  notes: string;
  skipped?: boolean;
};

function money(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

function decisionVariant(d: Decision): "default" | "secondary" | "destructive" {
  return d === "APPROVE" ? "default" : d === "REFER" ? "secondary" : "destructive";
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-foreground/60">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

export function UnderwritingResults({
  perFile,
  aggregate,
  decision,
  review,
}: {
  perFile: StatementMetrics[];
  aggregate: AggregateMetrics | null;
  decision: ScorecardResult | null;
  review: ReviewView | null;
}) {
  if (perFile.length === 0 && !aggregate) return null;

  return (
    <div className="flex flex-col gap-6">
      {/* Final decision */}
      {decision && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              Underwriting decision
              <Badge variant={decisionVariant(decision.decision)}>{decision.decision}</Badge>
            </CardTitle>
            <CardDescription>
              Risk score {decision.score}/100
              {decision.decision === "APPROVE" && ` · offer up to ${money(decision.maxOffer)}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {decision.fundingEstimate && decision.fundingEstimate.typical > 0 && (
              <div className="rounded-md border bg-muted/30 p-3">
                <p className="text-xs text-foreground/60">
                  Typical funding for this profile
                </p>
                <p className="text-lg font-semibold tabular-nums">
                  {money(decision.fundingEstimate.typical)}
                  <span className="ml-2 text-sm font-normal text-foreground/60">
                    (commonly {money(decision.fundingEstimate.low)}–
                    {money(decision.fundingEstimate.high)})
                  </span>
                </p>
                <p className="mt-1 text-xs text-foreground/50">
                  Market estimate based on cash flow — typically 0.5–1.5× monthly deposits,
                  risk-adjusted. Independent of the decision above.
                </p>
              </div>
            )}
            <ul className="list-disc pl-5 text-sm text-foreground/80">
              {decision.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            {review && !review.skipped && (
              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                <p className="mb-1 font-medium">
                  AI review{" "}
                  <span className="text-foreground/60">
                    ({review.agreesWithRules ? "concurs" : "flagged disagreement"})
                  </span>
                </p>
                <p className="text-foreground/80">{review.narrative}</p>
                {review.riskFlags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {review.riskFlags.map((f, i) => (
                      <Badge key={i} variant="outline">
                        {f}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Combined summary */}
      {aggregate && (
        <Card>
          <CardHeader>
            <CardTitle>Combined summary</CardTitle>
            <CardDescription>
              Across {aggregate.statementCount} statement
              {aggregate.statementCount === 1 ? "" : "s"}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Metric label="Total deposits" value={money(aggregate.totalDeposits)} />
            <Metric label="Avg monthly deposits" value={money(aggregate.avgMonthlyDeposits)} />
            <Metric label="Avg daily balance" value={money(aggregate.averageDailyBalance)} />
            <Metric label="Latest ending balance" value={money(aggregate.latestEndingBalance)} />
            <Metric label="Total NSFs" value={String(aggregate.totalNsfCount)} />
            <Metric label="NSF fees" value={money(aggregate.totalNsfFees)} />
            <Metric label="Overdrafts" value={String(aggregate.totalOverdraftCount)} />
            <Metric label="Days negative" value={String(aggregate.totalDaysNegative)} />
          </CardContent>
        </Card>
      )}

      {/* Per-statement cards */}
      {perFile.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {perFile.map((m, i) => (
            <Card key={i}>
              <CardHeader>
                <CardTitle className="truncate text-base">{m.fileName}</CardTitle>
                <CardDescription>
                  {[m.bankName, m.accountLast4 && `••${m.accountLast4}`]
                    .filter(Boolean)
                    .join(" · ") || "Statement"}
                  {m.periodStart && m.periodEnd && (
                    <>
                      {" · "}
                      {m.periodStart} → {m.periodEnd}
                    </>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3">
                <Metric label="Deposits" value={`${money(m.totalDeposits)} (${m.depositCount})`} />
                <Metric label="Avg daily balance" value={money(m.averageDailyBalance)} />
                <Metric label="NSFs" value={`${m.nsfCount}${m.nsfFees ? ` · ${money(m.nsfFees)}` : ""}`} />
                <Metric label="Days negative" value={String(m.daysNegative)} />
                <Metric label="Ending balance" value={money(m.endingBalance)} />
                <Metric label="Withdrawals" value={`${money(m.totalWithdrawals)} (${m.withdrawalCount})`} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
