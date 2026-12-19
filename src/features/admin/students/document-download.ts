import { DOC_LABELS } from "./logic";

const EXT_BY_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "text/plain": "txt",
};

/**
 * File name for a learner document saved to the admin's device, ready to upload to the RTO site:
 * "Anjali Menon - ID proof.pdf". Keeps the uploaded file's extension when it has one.
 */
export function documentDownloadName(studentName: string, docType: string, mimeType: string, originalName: string | null): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  const fromName = originalName?.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
  const ext = fromName ?? EXT_BY_TYPE[mimeType.toLowerCase()] ?? "bin";
  const label = DOC_LABELS[docType] ?? docType.replace(/_/g, " ");
  return `${clean(studentName) || "Learner"} - ${clean(label)}.${ext}`;
}

/** Content-Disposition value that survives non-ASCII names (RFC 6266 / 5987). */
export function contentDisposition(kind: "inline" | "attachment", fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
