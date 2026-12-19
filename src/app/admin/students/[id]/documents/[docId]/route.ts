import { contentDisposition, documentDownloadName } from "@/features/admin/students/document-download";
import { getDocumentFile } from "@/features/admin/students/queries";
import { requireRole } from "@/server/auth/session";

export const dynamic = "force-dynamic";

/**
 * Streams a stored document (kept as a data URL) so pages never inline large files.
 * `?download=1` saves it to the admin's device as "<Learner> - <Document>.<ext>", ready to upload to the RTO site.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string; docId: string }> }) {
  await requireRole("admin");
  const { id, docId } = await ctx.params;
  const doc = await getDocumentFile(id, docId);
  const match = doc?.fileUrl.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  if (!doc || !match) return new Response("Not found", { status: 404 });
  const [, type, isB64, body] = match;
  const bytes = isB64 ? Buffer.from(body!, "base64") : Buffer.from(decodeURIComponent(body!));
  const download = new URL(req.url).searchParams.get("download") === "1";
  const fileName = documentDownloadName(doc.studentName, doc.type, type!, doc.fileName);
  return new Response(bytes, {
    headers: {
      "content-type": type!,
      "content-disposition": contentDisposition(download ? "attachment" : "inline", fileName),
      "cache-control": "private, no-store",
    },
  });
}
