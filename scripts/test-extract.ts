#!/usr/bin/env node
/**
 * Standalone LlamaExtract smoke test — validates the bank-statement schema +
 * tier against a real file before running the full workflow.
 *
 *   LLAMA_CLOUD_API_KEY=... npx tsx scripts/test-extract.ts ./sample-statement.pdf
 */
import { createLlamaClient } from "@/lib/llama/client";
import { bankStatementJsonSchema } from "@/lib/llama/bank-statement-schema";
import { deriveMetrics } from "@/lib/underwriting/derive";
import type { BankStatement } from "@/lib/llama/bank-statement-schema";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: npx tsx scripts/test-extract.ts <file>");
    process.exit(1);
  }

  const client = createLlamaClient();
  const buffer = await readFile(path);
  const name = basename(path);

  const uploaded = await client.files.create({
    file: new File([buffer], name),
    purpose: "extract",
  });

  let job = await client.extract.create({
    file_input: uploaded.id,
    configuration: {
      data_schema: bankStatementJsonSchema,
      extraction_target: "per_doc",
      tier: "agentic",
      cite_sources: true,
      confidence_scores: true,
    },
  });

  const terminal = ["COMPLETED", "FAILED", "CANCELLED"];
  while (!terminal.includes(job.status)) {
    await new Promise((r) => setTimeout(r, 2500));
    job = await client.extract.get(job.id);
    console.log("status:", job.status);
  }

  if (job.status !== "COMPLETED" || !job.extract_result) {
    console.error("Extraction failed:", job.status, job.error_message);
    process.exit(1);
  }

  const extracted = job.extract_result as unknown as BankStatement;
  console.log("\n=== Raw extract ===");
  console.log(JSON.stringify(extracted, null, 2));
  console.log("\n=== Derived underwriting metrics ===");
  console.log(JSON.stringify(deriveMetrics(name, extracted), null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
