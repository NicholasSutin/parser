import type { StatementMetrics } from "@/lib/underwriting/derive";

export type MonthlyPoint = {
  periodStart: string | null;
  periodEnd: string | null;
  totalDeposits: number;
  endingBalance: number | null;
  nsfCount: number;
};

/**
 * Combined, cross-statement underwriting profile. Spans `statementCount`
 * statements (typically one month each), so totals are "over the period" and
 * monthly figures are per-statement averages.
 */
export type AggregateMetrics = {
  statementCount: number;
  totalDeposits: number;
  avgMonthlyDeposits: number;
  totalDepositCount: number;
  avgMonthlyDepositCount: number;
  totalNsfCount: number;
  totalNsfFees: number;
  totalOverdraftCount: number;
  totalDaysNegative: number;
  averageDailyBalance: number | null;
  latestEndingBalance: number | null;
  /** Ordered oldest → newest for trend display. */
  trend: MonthlyPoint[];
};

function sortByPeriod(a: StatementMetrics, b: StatementMetrics): number {
  const da = a.periodStart ?? a.periodEnd ?? "";
  const db = b.periodStart ?? b.periodEnd ?? "";
  return da.localeCompare(db);
}

export function combineStatements(perFile: StatementMetrics[]): AggregateMetrics {
  const ordered = [...perFile].sort(sortByPeriod);
  const n = ordered.length || 1;

  const totalDeposits = ordered.reduce((s, m) => s + m.totalDeposits, 0);
  const totalDepositCount = ordered.reduce((s, m) => s + m.depositCount, 0);
  const totalNsfCount = ordered.reduce((s, m) => s + m.nsfCount, 0);
  const totalNsfFees = ordered.reduce((s, m) => s + m.nsfFees, 0);
  const totalOverdraftCount = ordered.reduce((s, m) => s + m.overdraftCount, 0);
  const totalDaysNegative = ordered.reduce((s, m) => s + m.daysNegative, 0);

  const adbValues = ordered
    .map((m) => m.averageDailyBalance)
    .filter((v): v is number => typeof v === "number");
  const averageDailyBalance =
    adbValues.length > 0
      ? adbValues.reduce((a, b) => a + b, 0) / adbValues.length
      : null;

  const latestEndingBalance =
    [...ordered].reverse().find((m) => m.endingBalance !== null)?.endingBalance ?? null;

  return {
    statementCount: ordered.length,
    totalDeposits,
    avgMonthlyDeposits: totalDeposits / n,
    totalDepositCount,
    avgMonthlyDepositCount: totalDepositCount / n,
    totalNsfCount,
    totalNsfFees,
    totalOverdraftCount,
    totalDaysNegative,
    averageDailyBalance,
    latestEndingBalance,
    trend: ordered.map((m) => ({
      periodStart: m.periodStart,
      periodEnd: m.periodEnd,
      totalDeposits: m.totalDeposits,
      endingBalance: m.endingBalance,
      nsfCount: m.nsfCount,
    })),
  };
}
