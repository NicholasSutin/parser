import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { StatementUploader } from "@/components/statement-uploader";

export default async function ProtectedPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    redirect("/auth/login");
  }

  return (
    <div className="flex-1 w-full flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-semibold text-2xl">Underwrite bank statements</h1>
        <p className="text-foreground/70">
          Upload business bank statements to extract underwriting metrics —
          deposits, average daily balance, NSFs, overdrafts, negative days — and
          get an SMB lending decision.
        </p>
      </div>
      <StatementUploader />
    </div>
  );
}
