import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import {
  runUnderwriting,
  type UnderwritingFile,
} from "@/lib/underwriting/run";
import type { ProgressEvent } from "@/lib/underwriting/progress";

// LlamaExtract polling can run for a while; give the route room.
export const maxDuration = 300;

/**
 * POST /api/applications
 * Auth → store uploaded statements → run the underwriting pipeline, streaming
 * NDJSON progress events back in the response body. The application id is
 * returned in the `x-application-id` header.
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
  const files: UnderwritingFile[] = [];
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

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ProgressEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        await runUnderwriting(applicationId, userId, files, emit);
      } catch (e) {
        await supabase
          .from("applications")
          .update({ status: "FAILED" })
          .eq("id", applicationId);
        emit({
          step: "Error",
          status: "error",
          message: e instanceof Error ? e.message : "Underwriting failed.",
          at: Date.now(),
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-application-id": applicationId,
    },
  });
}
