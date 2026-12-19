import { randomUUID, randomBytes } from "node:crypto";
import { qrImage } from "./qr";

export type Pickup = {
  label: string;
  // Ordered [longitude, latitude] pairs from the vehicle to the waiting point.
  route: [number, number][];
  model: string;
  registration: string;
};

type Request = {
  id: string;
  lesson: string;
  instructor: string;
  student: string;
  name: string;
  pickup: Pickup;
  expires: number;
  phase: "waiting" | "prompt" | "declined" | "ready" | "started";
  token?: string;
  image?: string;
};

export class CheckIns {
  private records = new Map<string, Request>();

  clear(student: string, id: string) {
    if (this.current(student)?.id === id) this.records.delete(student);
  }

  current(student: string) {
    for (const [key, record] of this.records) {
      if (record.expires <= Date.now()) this.records.delete(key);
    }
    return this.records.get(student);
  }

  send(input: Pick<Request, "lesson" | "student" | "instructor" | "name" | "pickup">, arrived: boolean) {
    const previous = this.current(input.student);
    if (previous && !["waiting", "declined"].includes(previous.phase)) return false;
    this.records.set(input.student, {
      ...input, id: randomUUID(), phase: arrived ? "prompt" : "waiting",
      expires: Date.now() + (arrived ? 5 : 60) * 60_000,
    });
    return true;
  }

  answer(student: string, id: string, yes: boolean) {
    const record = this.current(student);
    if (!record || record.id !== id || record.phase !== "prompt") return false;
    if (!yes) {
      record.phase = "declined";
      return true;
    }
    const token = randomBytes(16).toString("base64url");
    record.image = qrImage(token);
    record.token = token;
    record.phase = "ready";
    record.expires = Date.now() + 120_000;
    return true;
  }

  scan(student: string, instructor: string, lesson: string, token: string) {
    const record = this.current(student);
    if (!record || record.phase !== "ready" || record.instructor !== instructor ||
        record.lesson !== lesson || record.token !== token) return false;
    delete record.token;
    delete record.image;
    record.phase = "started";
    record.expires = Date.now() + 2 * 60 * 60_000;
    return true;
  }
}

// Local development only. Shared deployments need a transactional store.
const runtime = globalThis as typeof globalThis & { driveGuruCheckIns?: CheckIns };
export const checkIns = runtime.driveGuruCheckIns ??= new CheckIns();
