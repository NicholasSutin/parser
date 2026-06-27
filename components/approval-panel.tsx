"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Human-in-the-loop control for a REFER application. Approving/declining resumes
 * the suspended workflow via the decision route.
 */
export function ApprovalPanel({
  applicationId,
  onResolved,
}: {
  applicationId: string;
  onResolved?: (approved: boolean) => void;
}) {
  const [submitting, setSubmitting] = useState<null | "approve" | "decline">(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(approved: boolean) {
    setSubmitting(approved ? "approve" : "decline");
    setError(null);
    try {
      const res = await fetch(`/api/applications/${applicationId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      onResolved?.(approved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setSubmitting(null);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex flex-col gap-1">
        <p className="font-medium">Underwriter review required</p>
        <p className="text-sm text-foreground/70">
          This application was referred for manual review. Approve to extend an offer, or decline.
        </p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button onClick={() => decide(true)} disabled={submitting !== null}>
          {submitting === "approve" ? "Approving…" : "Approve"}
        </Button>
        <Button
          variant="outline"
          onClick={() => decide(false)}
          disabled={submitting !== null}
        >
          {submitting === "decline" ? "Declining…" : "Decline"}
        </Button>
      </div>
    </div>
  );
}
