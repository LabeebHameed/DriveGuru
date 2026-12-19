import { getDocumentFile } from "@/features/admin/students/queries";
import { requireRole } from "@/server/auth/session";

export const dynamic = "force-dynamic";

/** Streams a stored document (kept as a data URL) so pages never inline large files. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; docId: string }> }) {
  await requireRole("admin");
  const { id, docId } = await ctx.params;
  const doc = await getDocumentFile(id, docId);
  const match = doc?.fileUrl.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  if (!doc || !match) return new Response("Not found", { status: 404 });
  const [, type, isB64, body] = match;
  const bytes = isB64 ? Buffer.from(body!, "base64") : Buffer.from(decodeURIComponent(body!));
  return new Response(bytes, {
    headers: { "content-type": type!, "content-disposition": `inline; filename="${(doc.fileName ?? "document").replace(/"/g, "")}"`, "cache-control": "private, no-store" },
  });
}
