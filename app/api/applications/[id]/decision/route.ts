import { NextResponse, type NextRequest } from "next/server";
import { resumeHook } from "workflow/api";

import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/applications/[id]/decision
 * Human-in-the-loop: an underwriter approves/declines a REFER application,
 * resuming the suspended workflow via its deterministic hook token.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError || !claims?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Ownership check (RLS also enforces this, but fail fast with a clear error).
  const { data: app, error: lookupError } = await supabase
    .from("applications")
    .select("id, status")
    .eq("id", id)
    .single();
  if (lookupError || !app) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }
  if (app.status !== "REFER") {
    return NextResponse.json(
      { error: `Application is not awaiting review (status: ${app.status}).` },
      { status: 409 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const approved = Boolean(body?.approved);
  const reviewer =
    (typeof body?.reviewer === "string" && body.reviewer) ||
    (claims.claims.email as string) ||
    "underwriter";

  await resumeHook(`approval-${id}`, { approved, reviewer });

  return NextResponse.json({ ok: true, approved });
}
