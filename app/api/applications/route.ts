import { NextResponse, type NextRequest } from "next/server";
import { start, getRun } from "workflow/api";

import { createClient } from "@/lib/supabase/server";
import { underwritingWorkflow, type WorkflowFile } from "@/workflows/underwriting";

// LlamaExtract polling can run for a while; give the route room.
export const maxDuration = 300;

/**
 * POST /api/applications
 * Auth → store uploaded statements in Supabase Storage → start the durable
 * underwriting workflow. Returns the application + run id for streaming.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError || !claims?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = claims.claims.sub as string;

  const form = await request.formData();
  const uploads = form.getAll("files").filter((f): f is File => f instanceof File);
  if (uploads.length === 0) {
    return NextResponse.json({ error: "No files provided." }, { status: 400 });
  }

  // Create the application row (RLS: user_id = auth.uid()).
  const { data: app, error: insertError } = await supabase
    .from("applications")
    .insert({ user_id: userId, status: "PROCESSING" })
    .select("id")
    .single();
  if (insertError || !app) {
    return NextResponse.json(
      { error: `Could not create application: ${insertError?.message}` },
      { status: 500 },
    );
  }
  const applicationId = app.id as string;

  // Upload originals to  statements/<user_id>/<application_id>/<name>.
  const files: WorkflowFile[] = [];
  for (const file of uploads) {
    const path = `${userId}/${applicationId}/${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage
      .from("statements")
      .upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (uploadError) {
      return NextResponse.json(
        { error: `Upload failed for ${file.name}: ${uploadError.message}` },
        { status: 500 },
      );
    }
    files.push({ path, name: file.name });
  }

  // Kick off the durable workflow (returns immediately).
  const run = await start(underwritingWorkflow, [applicationId, userId, files]);

  await supabase
    .from("applications")
    .update({ run_id: run.runId })
    .eq("id", applicationId);

  return NextResponse.json({ applicationId, runId: run.runId });
}

/**
 * GET /api/applications?runId=...
 * Streams the workflow's live progress events to the client.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError || !claims?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const runId = request.nextUrl.searchParams.get("runId");
  if (!runId) {
    return NextResponse.json({ error: "Missing runId" }, { status: 400 });
  }

  const stream = getRun(runId).getReadable();
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
