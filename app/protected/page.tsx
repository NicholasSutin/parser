import { Suspense } from "react";

import ProtectedContent from "./protected-content";

export default function ProtectedPage() {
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
      <Suspense fallback={<div>Loading...</div>}>
        <ProtectedContent />
      </Suspense>
    </div>
  );
}
