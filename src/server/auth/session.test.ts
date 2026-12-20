import { expect, test, vi } from "vitest";
import { getSession, requireRole } from "./session";

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), verify: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/env", () => ({ env: { sessionSecret: "test" } }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => ({value: "test"}) }) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw Error(path); } }));
vi.mock("./token", () => ({ SESSION_COOKIE: "test", verifySession: mocks.verify }));
vi.mock("@/db/client", () => ({
  getDb: () => ({ select: () => ({ from: () => ({ where: mocks.lookup }) }) }),
}));

test("a stale login cannot bounce between the instructor page and login", async () => {
  const session = { sub: "old-id", role: "instructor", exp: 123 };
  mocks.verify.mockResolvedValue(session);
  mocks.lookup.mockResolvedValue([]);
  await expect(requireRole("instructor")).rejects.toThrow("/login");
  expect(await getSession()).toBeNull();
  mocks.lookup.mockResolvedValue([{ role: "student" }]);
  expect(await getSession()).toBeNull();
  mocks.lookup.mockResolvedValue([{ role: "instructor", active: false }]);
  expect(await getSession()).toBeNull();
  mocks.lookup.mockResolvedValue([{ role: "instructor", active: true }]);
  expect(await requireRole("instructor")).toEqual(session);
});
