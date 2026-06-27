import { z } from "zod";

/**
 * LlamaExtract schema for a single business bank-statement period.
 *
 * Field descriptions are not just documentation — LlamaExtract feeds them to the
 * extraction model to decide what to pull. Keep them specific. Every field is
 * nullable so the model can leave a value blank rather than hallucinate; we
 * reconcile / compute fallbacks in `lib/underwriting/derive.ts`.
 */

export const TransactionSchema = z.object({
  date: z
    .string()
    .nullable()
    .describe("Transaction date, ISO 8601 (YYYY-MM-DD) if it can be normalized."),
  description: z
    .string()
    .nullable()
    .describe("The transaction description / memo line as printed."),
  amount: z
    .number()
    .nullable()
    .describe(
      "Signed amount in dollars: positive for credits/deposits, negative for debits/withdrawals/fees.",
    ),
  type: z
    .enum(["deposit", "withdrawal", "fee", "nsf", "other"])
    .nullable()
    .describe(
      "Classify the line: 'deposit' (credit), 'withdrawal' (debit), 'fee' (service/maintenance/overdraft fee), 'nsf' (non-sufficient-funds / returned-item / insufficient-funds charge), else 'other'.",
    ),
  running_balance: z
    .number()
    .nullable()
    .describe("Account balance after this transaction, if the statement prints it."),
});

export const BankStatementSchema = z.object({
  // --- Header ---
  bank_name: z.string().nullable().describe("Name of the bank or financial institution."),
  account_holder: z
    .string()
    .nullable()
    .describe("Business / account holder name as printed on the statement."),
  account_last4: z
    .string()
    .nullable()
    .describe("Last 4 digits of the account number only (never the full number)."),
  statement_period_start: z
    .string()
    .nullable()
    .describe("Start date of the statement period, YYYY-MM-DD."),
  statement_period_end: z
    .string()
    .nullable()
    .describe("End date of the statement period, YYYY-MM-DD."),

  // --- Balances ---
  beginning_balance: z
    .number()
    .nullable()
    .describe("Opening / beginning balance for the period."),
  ending_balance: z
    .number()
    .nullable()
    .describe("Closing / ending balance for the period."),
  average_daily_balance: z
    .number()
    .nullable()
    .describe("Average daily balance, as reported in the statement summary if present."),

  // --- Aggregates ---
  total_deposits: z
    .number()
    .nullable()
    .describe("Total dollar value of all credits / deposits for the period."),
  deposit_count: z
    .number()
    .nullable()
    .describe("Number of separate deposit / credit transactions in the period."),
  total_withdrawals: z
    .number()
    .nullable()
    .describe("Total dollar value of all debits / withdrawals for the period (as a positive number)."),
  withdrawal_count: z
    .number()
    .nullable()
    .describe("Number of separate withdrawal / debit transactions in the period."),

  // --- Underwriting risk signals ---
  nsf_count: z
    .number()
    .nullable()
    .describe(
      "Count of non-sufficient-funds events: NSF, returned items, insufficient-funds charges, returned-deposit items. Count occurrences, not dollars.",
    ),
  nsf_fees: z
    .number()
    .nullable()
    .describe("Total dollars charged in NSF / returned-item fees during the period."),
  overdraft_count: z
    .number()
    .nullable()
    .describe("Count of overdraft occurrences or overdraft fees charged during the period."),
  overdraft_fees: z
    .number()
    .nullable()
    .describe("Total dollars charged in overdraft fees during the period."),
  days_negative: z
    .number()
    .nullable()
    .describe(
      "Number of days the account carried a negative balance during the period, if determinable from the statement.",
    ),

  // --- Detail ---
  transactions: z
    .array(TransactionSchema)
    .describe("Every transaction line item listed on the statement, in order."),
});

export type BankStatement = z.infer<typeof BankStatementSchema>;
export type Transaction = z.infer<typeof TransactionSchema>;

/**
 * JSON Schema form passed to LlamaExtract's `data_schema`. Typed to the SDK's
 * loose JSON-value record shape (the Zod payload type is more specific than the
 * SDK accepts).
 */
export const bankStatementJsonSchema = z.toJSONSchema(
  BankStatementSchema,
) as unknown as Record<
  string,
  string | number | boolean | unknown[] | Record<string, unknown> | null
>;
