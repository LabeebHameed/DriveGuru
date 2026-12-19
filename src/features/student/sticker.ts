// Public, stable vehicle identifier. The printed code contains no student data.
export function stickerCode(id: string) {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) throw new Error("Invalid vehicle ID");
  return "DG1:" + Buffer.from(id.replaceAll("-", ""), "hex").toString("base64url");
}
