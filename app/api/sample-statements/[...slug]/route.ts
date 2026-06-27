import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const SAMPLES_DIR = path.join(process.cwd(), "data", "sample-statements");

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string[] }> },
) {
  const { slug } = await params;
  if (!slug || slug.length < 2) {
    return new NextResponse("Not found", { status: 404 });
  }

  const filePath = path.join(SAMPLES_DIR, ...slug);

  if (!filePath.startsWith(SAMPLES_DIR)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  try {
    const buffer = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
          ? "image/png"
          : ext === ".jpg" || ext === ".jpeg"
            ? "image/jpeg"
            : ext === ".xlsx"
              ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              : ext === ".csv"
                ? "text/csv"
                : "application/octet-stream";

    return new NextResponse(buffer, {
      headers: { "Content-Type": contentType },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
