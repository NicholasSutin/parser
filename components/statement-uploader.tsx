"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FileText, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";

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

export function StatementUploader() {
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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

  // UI scaffold only — wiring to LlamaParse comes later.
  function handleParse() {
    setFiles((prev) => prev.map((f) => ({ ...f, status: "parsing" })));
  }

  return (
    <div className="flex flex-col gap-6">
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
          <p className="font-medium">Drop financial statements here</p>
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

      {files.length > 0 && (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col divide-y rounded-lg border">
            {files.map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-3 p-3 text-sm"
              >
                <FileText className="size-5 shrink-0 text-foreground/60" />
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="truncate font-medium">{f.file.name}</span>
                  <span className="text-xs text-foreground/60">
                    {formatSize(f.file.size)}
                  </span>
                </div>
                <span className="text-xs text-foreground/60 capitalize">
                  {f.status}
                </span>
                <button
                  type="button"
                  onClick={() => removeFile(f.id)}
                  aria-label={`Remove ${f.file.name}`}
                  className="rounded p-1 hover:bg-accent"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setFiles([])}
              className="text-sm text-foreground/60 hover:underline"
            >
              Clear all
            </button>
            <Button onClick={handleParse}>
              Parse {files.length} {files.length === 1 ? "file" : "files"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
