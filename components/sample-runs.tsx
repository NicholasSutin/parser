"use client";

import { Button } from "@/components/ui/button";
import { Beaker, FileText, Loader2 } from "lucide-react";
import { useState } from "react";

type SampleSet = {
  id: string;
  name: string;
  description: string;
  files: string[];
};

const sampleSets: SampleSet[] = [
  {
    id: "ex-1",
    name: "Example 1",
    description: '4 months — EXAMPLE Business (Mar–Jun 2026)',
    files: [
      "EXAMPLE_Business_Statement_March_2026.pdf",
      "EXAMPLE_Business_Statement_April_2026.pdf",
      "EXAMPLE_Business_Statement_May_2026.pdf",
      "EXAMPLE_Business_Statement_June_2026.pdf",
    ],
  },
  {
    id: "ex-2",
    name: "Example 2",
    description: "4 months — unnamed (Feb–May 2026)",
    files: [
      "Statement_2026_02_February.pdf",
      "Statement_2026_03_March.pdf",
      "Statement_2026_04_April.pdf",
      "Statement_2026_05_May.pdf",
    ],
  },
  {
    id: "ex-3",
    name: "Example 3",
    description: "6 months (Jan–Jun 2026)",
    files: [
      "Statement_2026_January.pdf",
      "Statement_2026_February.pdf",
      "Statement_2026_March.pdf",
      "Statement_2026_April.pdf",
      "Statement_2026_May.pdf",
      "Statement_2026_June.pdf",
    ],
  },
  {
    id: "ex-4",
    name: "Example 4",
    description: "4 months — Apex Bank (Mar–Jun 2026)",
    files: [
      "apex_bank_statement_mar2026_v2.pdf",
      "apex_bank_statement_apr2026_v2.pdf",
      "apex_bank_statement_may2026_v2.pdf",
      "apex_bank_statement_jun2026_v2.pdf",
    ],
  },
];

export function SampleRuns({
  onSelectSample,
}: {
  onSelectSample: (files: File[]) => void;
}) {
  const [loading, setLoading] = useState<string | null>(null);

  async function handleRun(set: SampleSet) {
    setLoading(set.id);
    try {
      const files = await Promise.all(
        set.files.map(async (filename) => {
          const res = await fetch(
            `/api/sample-statements/${set.id}/${encodeURIComponent(filename)}`,
          );
          const blob = await res.blob();
          return new File([blob], filename, { type: "application/pdf" });
        }),
      );
      onSelectSample(files);
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Beaker className="size-4 text-foreground/60" />
        <p className="text-sm font-medium">Sample test runs</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sampleSets.map((set) => (
          <div
            key={set.id}
            className="flex items-center justify-between gap-3 rounded-lg border p-3"
          >
            <div className="flex flex-col min-w-0">
              <p className="text-sm font-medium truncate">{set.name}</p>
              <p className="text-xs text-foreground/60 truncate">
                {set.description}
              </p>
              <p className="text-xs text-foreground/40 mt-0.5">
                <FileText className="inline size-3 mr-0.5" />
                {set.files.length} files
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="cursor-pointer"
              disabled={loading === set.id}
              onClick={() => handleRun(set)}
            >
              {loading === set.id ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                "Run test"
              )}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
