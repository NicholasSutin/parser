"use client";

import { useState } from "react";

import { SampleRuns } from "@/components/sample-runs";
import { StatementUploader } from "@/components/statement-uploader";

export function DashboardContent() {
  const [sampleFiles, setSampleFiles] = useState<File[]>([]);

  return (
    <div className="flex flex-col gap-8">
      <SampleRuns onSelectSample={setSampleFiles} />
      <hr className="border-t" />
      <StatementUploader sampleFiles={sampleFiles} />
    </div>
  );
}
