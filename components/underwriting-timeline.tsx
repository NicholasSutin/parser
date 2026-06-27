"use client";

import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ProgressEvent } from "@/lib/underwriting/progress";

function Icon({ status }: { status: ProgressEvent["status"] }) {
  switch (status) {
    case "running":
      return <Loader2 className="size-4 animate-spin text-foreground/60" />;
    case "done":
      return <CheckCircle2 className="size-4 text-emerald-600" />;
    case "awaiting":
      return <Clock className="size-4 text-amber-600" />;
    case "error":
      return <XCircle className="size-4 text-destructive" />;
  }
}

export function UnderwritingTimeline({ events }: { events: ProgressEvent[] }) {
  if (events.length === 0) return null;

  return (
    <ol className="flex flex-col gap-2 rounded-lg border p-4">
      {events.map((e, i) => (
        <li key={i} className="flex items-start gap-3 text-sm">
          <span className="mt-0.5">
            <Icon status={e.status} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{e.step}</span>
            <span className={cn("text-foreground/60", e.status === "error" && "text-destructive")}>
              {e.message}
            </span>
          </div>
          <time className="shrink-0 text-xs text-foreground/40">
            {new Date(e.at).toLocaleTimeString()}
          </time>
        </li>
      ))}
    </ol>
  );
}
