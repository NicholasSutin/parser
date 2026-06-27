/** A single progress event streamed from the underwriting workflow to the UI. */
export type ProgressEvent = {
  /** Logical step label, e.g. a file name or "Scoring". */
  step: string;
  status: "running" | "done" | "awaiting" | "error";
  message: string;
  /** epoch ms */
  at: number;
  /** Optional payload (per-file metrics, decision, etc.). */
  data?: unknown;
};
