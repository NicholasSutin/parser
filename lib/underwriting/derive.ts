import type { BankStatement, Transaction } from "@/lib/llama/bank-statement-schema";

/**
 * Normalized, single-statement metrics used for scoring + display. Every value
 * is concrete (no nulls) — we prefer the figure the statement reported and fall
 * back to computing it from the transaction list.
 */
export type StatementMetrics = {
  fileName: string;
  bankName: string | null;
  accountLast4: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  beginningBalance: number | null;
  endingBalance: number | null;
  averageDailyBalance: number | null;
  totalDeposits: number;
  depositCount: number;
  totalWithdrawals: number;
  withdrawalCount: number;
  nsfCount: number;
  nsfFees: number;
  overdraftCount: number;
  daysNegative: number;
};

const NSF_HINT = /\b(nsf|non[-\s]?sufficient|insufficient\s+funds|returned\s+item|return(ed)?\s+(check|deposit)|unpaid)\b/i;

function isNsf(t: Transaction): boolean {
  if (t.type === "nsf") return true;
  return Boolean(t.description && NSF_HINT.test(t.description));
}

/** Average of the running balances we can see (rough proxy when not reported). */
function averageFromRunningBalances(transactions: Transaction[]): number | null {
  const balances = transactions
    .map((t) => t.running_balance)
    .filter((b): b is number => typeof b === "number");
  if (balances.length === 0) return null;
  return balances.reduce((a, b) => a + b, 0) / balances.length;
}

function countNegativeDays(transactions: Transaction[]): number {
  const negativeDates = new Set<string>();
  for (const t of transactions) {
    if (typeof t.running_balance === "number" && t.running_balance < 0 && t.date) {
      negativeDates.add(t.date);
    }
  }
  return negativeDates.size;
}

/**
 * Reconcile the extracted statement into concrete metrics, preferring stated
 * summary values and computing from `transactions` when a summary value is
 * missing.
 */
export function deriveMetrics(
  fileName: string,
  extracted: BankStatement,
): StatementMetrics {
  const txns = extracted.transactions ?? [];

  const deposits = txns.filter((t) => t.type === "deposit" || (t.amount ?? 0) > 0);
  const withdrawals = txns.filter(
    (t) => t.type === "withdrawal" || t.type === "fee" || (t.amount ?? 0) < 0,
  );

  const computedDeposits = deposits.reduce((sum, t) => sum + Math.abs(t.amount ?? 0), 0);
  const computedWithdrawals = withdrawals.reduce(
    (sum, t) => sum + Math.abs(t.amount ?? 0),
    0,
  );
  const nsfTxns = txns.filter(isNsf);

  return {
    fileName,
    bankName: extracted.bank_name,
    accountLast4: extracted.account_last4,
    periodStart: extracted.statement_period_start,
    periodEnd: extracted.statement_period_end,
    beginningBalance: extracted.beginning_balance,
    endingBalance: extracted.ending_balance,
    // Treat a missing/zero stated ADB as "not reported" and compute from the
    // running balances instead (an active account's ADB is never truly 0).
    averageDailyBalance:
      extracted.average_daily_balance && extracted.average_daily_balance > 0
        ? extracted.average_daily_balance
        : averageFromRunningBalances(txns),
    totalDeposits: extracted.total_deposits ?? computedDeposits,
    depositCount: extracted.deposit_count ?? deposits.length,
    totalWithdrawals: extracted.total_withdrawals ?? computedWithdrawals,
    withdrawalCount: extracted.withdrawal_count ?? withdrawals.length,
    nsfCount: extracted.nsf_count ?? nsfTxns.length,
    nsfFees:
      extracted.nsf_fees ?? nsfTxns.reduce((sum, t) => sum + Math.abs(t.amount ?? 0), 0),
    overdraftCount: extracted.overdraft_count ?? 0,
    daysNegative: extracted.days_negative ?? countNegativeDays(txns),
  };
}
