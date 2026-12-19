import { CheckIns } from "./check-in";

// A simulated scan can only redeem a token issued by this isolated store.
const runtime = globalThis as typeof globalThis & { studentDemo?: CheckIns };
export const demoCheckIns = runtime.studentDemo ??= new CheckIns();

export function startDemo(student: string, name: string) {
  return demoCheckIns.send({
    student, name, instructor: "demo", lesson: "demo",
    pickup: { label: "Demo pickup", route: [], registration: "", model: "" },
  }, true);
}

export function simulateScan(student: string, id: string) {
  const record = demoCheckIns.current(student);
  if (!record?.token || record.id !== id) return false;
  return demoCheckIns.scan(student, "demo", "demo", record.token);
}
