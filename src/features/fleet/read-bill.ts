"use server";

import { requireRole } from "@/server/auth/session";

export async function readBill(data: FormData) {
  await requireRole("instructor");
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!account || !/^[a-f0-9]{32}$/i.test(account) || !token)
    return { error: "Cloudflare Workers AI credentials are missing or invalid." };
  const files = data.getAll("page");
  if (!files.length || files.length > 4) return { error: "Choose one to four bill pages." };
  const images: string[] = [];
  for (const file of files) {
    if (!(file instanceof File) || file.size > 4_000_000) return { error: "Choose a smaller bill image." };
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.toString("hex", 0, 3).startsWith("ffd8ff")) return { error: "Invalid bill image." };
    images.push("data:image/jpeg;base64," + bytes.toString("base64"));
  }
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/cloudflare/clairic`,
      {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          state: "", images,
          fields: { total: { type: "number", decimals: 2, unit: "INR", instructions:
            "Final grand total charged in Indian rupees after taxes and discounts. Exclude subtotal, fuel quantity, unit price, change and cash tendered. Return null if unclear or not INR." } },
        }),
      },
    );
    if (!response.ok) return { error: "Cloudflare could not process the bill (" + response.status + ")." };
    const { success, result } = await response.json();
    const { value, confidence, p_null, valid, complete } = result?.answers?.total ?? {};
    if (!success || result?.truncated || valid === false || complete === false ||
        !Number.isFinite(value) || value < 0.01 ||
        value > 9999999.99 || (confidence ?? 1) < 0.8 || (p_null ?? 0) >= 0.5)
      return { error: "Clairic couldn't identify a clear total." };
    return { amount: value.toFixed(2) };
  } catch {
    return { error: "Clairic could not read this bill. Try a clearer photo." };
  }
}
