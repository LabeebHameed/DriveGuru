import { describe, expect, it } from "vitest";
import { contentDisposition, documentDownloadName } from "./document-download";
import { DOC_LABELS } from "./logic";

describe("documentDownloadName", () => {
  it("names the file after the learner and document type, keeping the original extension", () => {
    expect(documentDownloadName("Anjali Menon", "id_proof", "application/pdf", "scan001.PDF")).toBe(`Anjali Menon - ${DOC_LABELS.id_proof}.pdf`);
  });
  it("falls back to the MIME type for the extension", () => {
    expect(documentDownloadName("Anjali Menon", "photo", "image/jpeg", null)).toBe(`Anjali Menon - ${DOC_LABELS.photo}.jpg`);
  });
  it("strips characters that file systems reject", () => {
    expect(documentDownloadName('A/B: "C"', "other", "image/png", "x")).toMatch(/^A B C - .+\.png$/);
  });
});

describe("contentDisposition", () => {
  it("adds an ASCII fallback and a UTF-8 name", () => {
    expect(contentDisposition("attachment", "Ánjali - ID.pdf")).toBe(`attachment; filename="_njali - ID.pdf"; filename*=UTF-8''%C3%81njali%20-%20ID.pdf`);
  });
});
