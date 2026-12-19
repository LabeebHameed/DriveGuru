import { decide } from "./reports";
import { reports } from "@/db/schema";
import { expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { vehicles, users, courses, enrollments, lessons } from "@/db/schema";
import { operate, fleetFor } from "./store";

test("vehicle ownership, capacity, approval, maintenance and replacement", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("PGLITE_DIR", "memory://");
  const db = await getDb();
  const ids = await Promise.all(["instructor","instructor","student","student","admin"].map(async (role,i) => {
    const [u] = await db.insert(users).values({name:role,email:i+"@example.test",role:role as typeof users.$inferInsert.role,passwordHash:"test"}).returning();
    return u!.id;
  }));
  const [a,b,s,t,admin] = ids as [string,string,string,string,string];
  const [car,car2] = await db.insert(vehicles).values(["A","B"].map(regNumber=>({regNumber,type:"car" as const,name:regNumber}))).returning();
  const [broken] = await db.insert(vehicles).values({regNumber:"C",type:"car",name:"C",status:"breakdown"}).returning();
  expect((await fleetFor(a)).cars.find(c => c.id === broken!.id)?.label).toBe("Broken down");
  expect(await operate("instructor",a,"scan","driveguru:vehicle:"+broken!.qr)).toBe("Vehicle broken down.");
  const qr = "driveguru:vehicle:"+car!.qr;
  const bookings = new Map<string,string>();
  const scan = (who:string, code=qr)=>operate(who===a||who===b?"instructor":"student",who,"scan",code,
    who===a||who===b ? undefined : since, bookings.get(who), car!.id);
  expect(await operate("student",s,"scan",qr)).toBeTruthy();
  const results = await Promise.all([a,b].map(id=>operate("instructor",id,"scan",qr)));
  expect(results.filter(x=>!x)).toHaveLength(1);
  const owner = results[0] ? b : a;
  const since = (await fleetFor(owner)).cars[0]!.since;
  const act = (cmd:Parameters<typeof operate>[2],lesson?:string)=>operate("instructor",owner,cmd,car!.id,since,lesson);
  expect(await scan(owner,"driveguru:vehicle:"+car2!.qr)).toBeTruthy();
  expect(await scan(s)).toBeTruthy();
  const [course] = await db.insert(courses).values({name:"car",vehicleType:"car",priceInr:1,lessonMinutes:45,lessonCount:20}).returning();
  for (const studentId of [s,t]) {
    const [e] = await db.insert(enrollments).values({courseId:course!.id,studentId}).returning();
    const [lesson] = await db.insert(lessons).values({enrollmentId:e!.id,instructorId:owner,startsAt:new Date(),durationMinutes:course!.lessonMinutes}).returning();
    bookings.set(studentId,lesson!.id);
  }
  expect(await operate("student",s,"scan",qr,since,bookings.get(t),car!.id)).toBeTruthy();
  expect(await operate("student",s,"scan",qr,since,bookings.get(s),car2!.id)).toBeTruthy();
  expect(await scan(s,"driveguru:vehicle:"+car2!.qr)).toContain("Wrong vehicle");
  expect(await scan(s)).toBe("");
  expect((await fleetFor(owner)).riders[0]?.minutes).toBe(45);
  expect(await scan(s)).toBeTruthy();
  const id = (await fleetFor(owner)).riders[0]!.id;
  expect(await act("start",id)).toBeTruthy();
  expect(await act("confirm",id)).toBe("");
  expect(await scan(t)).toBeTruthy();
  expect(await act("cancel")).toBeTruthy();
  expect(await act("start",id)).toBe("");
  expect((await fleetFor(owner)).riders[0]?.minutes).toBe(45);
  expect(await act("drop",id)).toBeTruthy();
  expect(await act("finish",id)).toBe("");
  expect(await act("drop",id)).toBe("");
  const [report] = await db.insert(reports).values({vehicle:car!.id,author:owner,kind:"Maintenance expense",note:"Brakes",bill:"Pending",repair:"Pending"}).returning();
  expect(await decide(report!.id,"bill",true)).toBe("");
  expect(await decide(report!.id,"bill",false)).toBeTruthy();
  expect(await decide(report!.id,"repair",true)).toBeTruthy();
  expect(await act("cancel")).toBe("");
  expect(await decide(report!.id,"repair",true)).toBe("");
  expect(await scan(t)).toBeTruthy();
  expect(await scan(b)).toBeTruthy();
  expect(await operate("admin",admin,"clear",car!.id)).toBe("");
  expect(await scan(b)).toBe("");
  expect(await operate("admin",admin,"release",car!.id,(await fleetFor(b)).cars[0]!.since)).toBe("");
  expect(await operate("admin",admin,"rotate",car!.id)).toBe("");
  expect(await scan(a)).toBeTruthy();
  vi.unstubAllEnvs();
},30000);
