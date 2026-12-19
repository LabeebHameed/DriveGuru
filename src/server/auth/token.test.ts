import { describe, expect, it } from "vitest";
import { SESSION_TTL_SECONDS, signSession, verifySession } from "./token";

const SECRET = "test-secret";
const user = { id: "u1", role: "student" as const };

describe("session tokens", () => {
  it("round-trips the user id and role", async () => {
    const token = await signSession(user, SECRET);
    const payload = await verifySession(token, SECRET);
    expect(payload).toMatchObject({ sub: "u1", role: "student" });
  });

  it("rejects a token signed with another secret", async () => {
    expect(await verifySession(await signSession(user, "other"), SECRET)).toBeNull();
  });

  it("rejects a tampered payload", async () => {
    const [, sig] = (await signSession(user, SECRET)).split(".");
    const forged = btoa(JSON.stringify({ sub: "u1", role: "admin", exp: 9999999999 })).replace(/=+$/, "");
    expect(await verifySession(`${forged}.${sig}`, SECRET)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const issued = Date.now() - (SESSION_TTL_SECONDS + 1) * 1000;
    expect(await verifySession(await signSession(user, SECRET, issued), SECRET)).toBeNull();
  });

  it("rejects missing or malformed tokens", async () => {
    expect(await verifySession(undefined, SECRET)).toBeNull();
    expect(await verifySession("nope", SECRET)).toBeNull();
  });

  it("carries the guardian viewer flag", async () => {
    const token = await signSession({ ...user, viewer: "guardian" }, SECRET);
    expect(await verifySession(token, SECRET)).toMatchObject({ sub: "u1", role: "student", viewer: "guardian" });
  });

  it("leaves the viewer out for learner sessions and still accepts old tokens", async () => {
    const payload = await verifySession(await signSession(user, SECRET), SECRET);
    expect(payload).not.toBeNull();
    expect(payload!.viewer).toBeUndefined();
  });

  it("drops an unknown viewer value", async () => {
    const token = await signSession({ ...user, viewer: "admin" as never }, SECRET);
    expect((await verifySession(token, SECRET))!.viewer).toBeUndefined();
  });
});
