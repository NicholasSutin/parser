"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FileText, UploadCloud, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ApprovalPanel } from "@/components/approval-panel";
import { UnderwritingTimeline } from "@/components/underwriting-timeline";
import { UnderwritingResults, type ReviewView } from "@/components/underwriting-results";
import type { ProgressEvent } from "@/lib/underwriting/progress";
import type { StatementMetrics } from "@/lib/underwriting/derive";
import type { AggregateMetrics } from "@/lib/underwriting/aggregate";
import type { ScorecardResult } from "@/lib/underwriting/scorecard";

type Phase = "idle" | "running" | "awaiting" | "done" | "error";
type UploadStatus = "ready" | "parsing" | "done";

type QueuedFile = {
  id: string;
  file: File;
  status: UploadStatus;
};

const ACCEPTED = ".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.csv";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StatementUploader({ sampleFiles }: { sampleFiles?: File[] }) {
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [perFile, setPerFile] = useState<StatementMetrics[]>([]);
  const [aggregate, setAggregate] = useState<AggregateMetrics | null>(null);
  const [decision, setDecision] = useState<ScorecardResult | null>(null);
  const [review, setReview] = useState<ReviewView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sampleFiles && sampleFiles.length > 0) {
      setFiles(
        sampleFiles.map((file) => ({
          id: crypto.randomUUID(),
          file,
          status: "ready" as UploadStatus,
        })),
      );
      setPhase("idle");
      setEvents([]);
      setPerFile([]);
      setAggregate(null);
      setDecision(null);
      setReview(null);
      setError(null);
    }
  }, [sampleFiles]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = Array.from(list).map((file) => ({
      id: crypto.randomUUID(),
      file,
      status: "ready" as UploadStatus,
    }));
    setFiles((prev) => [...prev, ...next]);
  }

  function removeFile(id: string) {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }

  function reset() {
    setFiles([]);
    setPhase("idle");
    setApplicationId(null);
    setEvents([]);
    setPerFile([]);
    setAggregate(null);
    setDecision(null);
    setReview(null);
    setError(null);
  }

  function handleEvent(e: ProgressEvent) {
    setEvents((prev) => [...prev, e]);

    const data = e.data as Record<string, unknown> | undefined;

    // Per-file extraction result.
    if (e.status === "done" && data && "fileName" in data) {
      const metrics = data as unknown as StatementMetrics;
      setPerFile((prev) => [...prev, metrics]);
      setFiles((prev) =>
        prev.map((f) => (f.file.name === metrics.fileName ? { ...f, status: "done" } : f)),
      );
    }

    if (e.step === "Scoring" && e.status === "done" && data) {
      setAggregate(data.aggregate as AggregateMetrics);
      setDecision(data.scored as ScorecardResult);
    }
    if (e.step === "AI review" && e.status === "done" && data) {
      setReview(data as unknown as ReviewView);
    }
    if (e.step === "Underwriter review" && e.status === "awaiting") {
      setPhase("awaiting");
    }
    if (e.step === "Decision" && e.status === "done" && data) {
      setDecision(data as unknown as ScorecardResult);
    }
  }

  async function readStream(body: ReadableStream<Uint8Array>) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          handleEvent(JSON.parse(line) as ProgressEvent);
        } catch {
          // ignore partial / non-JSON lines
        }
      }
    }
  }

  async function handleParse() {
    if (files.length === 0) return;
    setPhase("running");
    setError(null);
    setEvents([]);
    setPerFile([]);
    setAggregate(null);
    setDecision(null);
    setReview(null);
    setApplicationId(null);
    setFiles((prev) => prev.map((f) => ({ ...f, status: "parsing" })));

    try {
      const form = new FormData();
      for (const f of files) form.append("files", f.file, f.file.name);

      // The POST response body IS the NDJSON progress stream.
      const res = await fetch("/api/applications", { method: "POST", body: form });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? `Upload failed (${res.status})`);
      }
      setApplicationId(res.headers.get("x-application-id"));

      await readStream(res.body);
      setPhase((p) => (p === "awaiting" ? "awaiting" : "done"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setPhase("error");
    }
  }

  const busy = phase === "running" || phase === "awaiting";

  return (
    <div className="flex flex-col gap-6">
      {phase === "idle" && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center transition-colors cursor-pointer",
            dragging
              ? "border-foreground/50 bg-accent"
              : "border-foreground/20 hover:bg-accent/50",
          )}
        >
          <UploadCloud className="size-8 text-foreground/60" />
          <div className="flex flex-col gap-1">
            <p className="font-medium">Drop business bank statements here</p>
            <p className="text-sm text-foreground/60">
              or click to browse — PDF, image, or spreadsheet
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPTED}
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {files.length > 0 && (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col divide-y rounded-lg border">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-3 p-3 text-sm">
                <FileText className="size-5 shrink-0 text-foreground/60" />
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="truncate font-medium">{f.file.name}</span>
                  <span className="text-xs text-foreground/60">{formatSize(f.file.size)}</span>
                </div>
                <span className="text-xs text-foreground/60 capitalize">{f.status}</span>
                {phase === "idle" && (
                  <button
                    type="button"
                    onClick={() => removeFile(f.id)}
                    aria-label={`Remove ${f.file.name}`}
                    className="rounded p-1 hover:bg-accent"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {phase === "idle" && (
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-sm text-foreground/60 hover:underline"
              >
                Clear all
              </button>
              <Button onClick={handleParse}>
                Underwrite {files.length} {files.length === 1 ? "statement" : "statements"}
              </Button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {(busy || events.length > 0) && <UnderwritingTimeline events={events} />}

      {phase === "awaiting" && applicationId && (
        <ApprovalPanel
          applicationId={applicationId}
          onResolved={(result) => {
            setDecision({
              score: result.score,
              decision: result.decision,
              reasons: result.reasons,
              maxOffer: result.maxOffer,
              fundingEstimate: result.fundingEstimate,
            });
            setPhase("done");
          }}
        />
      )}

      <UnderwritingResults
        perFile={perFile}
        aggregate={aggregate}
        decision={decision}
        review={review}
      />

      {(phase === "done" || phase === "error") && (
        <div>
          <Button variant="outline" onClick={reset}>
            Underwrite another applicant
          </Button>
        </div>
      )}
    </div>
  );
}
