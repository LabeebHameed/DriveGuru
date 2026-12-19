import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { documentTypeEnum, studentDocuments } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { readJson } from "../_lib/http";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024;
const DATA_URL = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

const body = z.object({
  type: z.enum(documentTypeEnum.enumValues),
  fileName: z.string().trim().min(1).max(200),
  dataUrl: z.string().max(Math.ceil((MAX_BYTES * 4) / 3) + 200),
});

const meta = (d: typeof studentDocuments.$inferSelect) => ({ id: d.id, type: d.type, fileName: d.fileName, verified: d.verified, uploadedAt: d.uploadedAt });

/** The learner's documents. Add `?withData=1` to include each file's data URL. */
export async function GET(req: Request) {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  const withData = new URL(req.url).searchParams.get("withData") === "1";
  const db = await getDb();
  const rows = await db.select().from(studentDocuments).where(eq(studentDocuments.studentId, auth.sub)).orderBy(desc(studentDocuments.uploadedAt));
  return Response.json({ documents: rows.map((d) => (withData ? { ...meta(d), dataUrl: d.fileUrl } : meta(d))) });
}

/** Upload a document as a base64 data URL (max 2 MB). */
export async function POST(req: Request) {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const m = DATA_URL.exec(input.dataUrl);
  if (!m) return jsonError("dataUrl must be a base64 data URL.");
  const bytes = Math.floor((m[2]!.length * 3) / 4) - (m[2]!.endsWith("==") ? 2 : m[2]!.endsWith("=") ? 1 : 0);
  if (bytes > MAX_BYTES) return jsonError("File is larger than 2 MB.", 413);

  const db = await getDb();
  const [row] = await db
    .insert(studentDocuments)
    .values({ studentId: auth.sub, type: input.type, fileName: input.fileName, fileUrl: input.dataUrl })
    .returning();
  return Response.json({ document: meta(row!) }, { status: 201 });
}
