import { createClient } from "@supabase/supabase-js";

import { config } from "@/lib/config";

/**
 * Service-role Supabase client for use **inside Workflow steps**.
 *
 * Workflow steps run on their own requests without the user's auth cookies, so
 * they cannot use the cookie-based server client. This client uses the secret
 * (service-role) key and bypasses RLS — every write must therefore set
 * `user_id` explicitly. Never import this into Client Components or expose it to
 * the browser.
 *
 * Create a new client per call (Fluid Compute reuses instances).
 */
export function createAdminClient() {
  const url = config.supabase.url;
  const secretKey = config.supabase.secretKey;

  if (!url || !secretKey) {
    throw new Error(
      "Missing Supabase admin credentials (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY).",
    );
  }

  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
