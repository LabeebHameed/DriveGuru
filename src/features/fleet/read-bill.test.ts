import { afterEach, expect, test, vi } from "vitest";
import { readBill } from "./read-bill";

const extract = vi.fn();
vi.mock("@/server/auth/session", () => ({ requireRole: vi.fn() }));

function mockCloudflare(value: number | null, confidence: number) {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a".repeat(32));
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test");
  vi.stubGlobal("fetch", extract);
  extract.mockResolvedValue(Response.json({ success: true, result: { answers: { total: { value, confidence } } } }));
}

function bill() {
  const data = new FormData();
  data.append("page", new Blob([new Uint8Array([255, 216, 255, 217])]), "page.jpg");
  return data;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  extract.mockReset();
});

test("no key means no upload", async () => {
  vi.stubGlobal("fetch", extract);
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "");
  expect((await readBill(bill())).error).toContain("credentials");
  expect(extract).not.toHaveBeenCalled();
});

test("returns a rupee total with paise for review", async () => {
  mockCloudflare(725.5, 0.97);
  expect(await readBill(bill())).toEqual({ amount: "725.50" });
  expect(extract).toHaveBeenCalledWith(expect.stringContaining("/ai/run/@cf/cloudflare/clairic"), expect.objectContaining({ method: "POST" }));
});

test.each([null, -1, 0, 10000000, 250])("rejects invalid or uncertain totals (%s)", async value => {
  mockCloudflare(value, value === 250 ? 0.4 : 1);
  expect((await readBill(bill())).error).toBeTruthy();
});
