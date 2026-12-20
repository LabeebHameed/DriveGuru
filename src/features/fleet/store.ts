import { newQrSecret, verifyVehicleQr } from "@/server/routing/qr";
import { env } from "@/server/env";
import { schoolBounds } from "@/features/student/report";
import { and, asc, eq, gte, lt, ne, or, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { vehicles as v, pickups as p, lessons as l, courses, enrollments, users } from "@/db/schema";
import type { Role } from "@/server/auth/roles";

export async function fleetFor(sub: string) {
  const db = await getDb();
  const fleet = await db.select().from(v).where(ne(v.status,"retired")).orderBy(asc(v.name));
  const riders = await db.select({ id:p.lesson, name:users.name, confirmed:p.confirmed, driving:p.driving,
    finished:p.finished, minutes:l.durationMinutes }).from(p).innerJoin(v,eq(v.id,p.vehicle))
    .innerJoin(users,eq(users.id,p.student)).innerJoin(l,eq(l.id,p.lesson))
    .where(eq(v.instructor,sub));
  return { riders, cars: fleet.map(c => ({ id:c.id, type:c.type, name:c.name, reg:c.regNumber, capacity:c.capacity,
    mine:c.instructor===sub, since:c.instructor===sub ? c.assigned?.toISOString() : undefined,
    label:c.status==="breakdown" ? "Broken down" : c.status==="in_service" ? "In repair" : c.instructor ? "On road" : "Available" })) };
}
export type Fleet = Awaited<ReturnType<typeof fleetFor>>;
export type Command = "scan"|"cancel"|"release"|"rotate"|"clear"|"confirm"|"reject"|"start"|"finish"|"drop";

export async function operate(role:Role, sub:string, action:Command, id:string, since?:string, lesson?:string, expectedVehicle?:string) {
  const scan = action==="scan";
  // Read the admin sticker locally. Never follow a URL provided by the scanner.
  const signed = scan ? /^(?:https?:\/\/[^/?#]+)?\/scan\/v\/([a-f0-9-]{36})\?s=([A-Za-z0-9_-]{16})$/.exec(id) : null;
  const token = signed?.[1] ?? (scan ? id.match(/^driveguru:vehicle:([0-9a-f-]{36})$/i)?.[1] : id);
  if (!token || !z.uuid().safeParse(token).success) return "Invalid vehicle QR.";
  const db = await getDb();
  return db.transaction(async tx => {
    const [car] = await tx.select().from(v).where(eq(scan && !signed ? v.qr : v.id,token)).for("update");
    if (!car || car.status==="retired" || (signed && !verifyVehicleQr(car.id, car.qrSecret, signed[2]!, env.sessionSecret))) return "Vehicle unavailable or QR replaced.";
    const key = eq(v.id,car.id);
    const repair = car.status==="in_service";
    const riders = await tx.select().from(p).where(eq(p.vehicle,car.id));
    const onboard = riders.filter(r=>r.confirmed).length;
    if (scan) {
      if (car.status === "breakdown") return "Vehicle broken down.";
      if (repair) return "Vehicle in repair.";
      if (role==="instructor") {
        if (car.instructor) return "Vehicle already assigned.";
        const [owned] = await tx.select().from(v).where(eq(v.instructor,sub));
        if (owned) return "Cancel your current assignment first.";
        await tx.update(v).set({instructor:sub,assigned:new Date()}).where(key);
        return "";
      }
      if (expectedVehicle !== car.id) return "Wrong vehicle. Check the registration and scan the assigned vehicle.";
      if (role!=="student" || !car.instructor) return "No active instructor for this vehicle.";
      if (!lesson || !since || since !== car.assigned?.toISOString()) return "Vehicle assignment changed.";
      if (riders.some(r=>r.student===sub)) return "Already checked in or awaiting approval.";
      if (onboard>=car.capacity) return "No seats available.";
      const {start:day, end} = schoolBounds();
      const [booking] = await tx.select({id:l.id}).from(l)
        .innerJoin(enrollments,eq(enrollments.id,l.enrollmentId)).innerJoin(courses,eq(courses.id,enrollments.courseId))
        .where(and(eq(enrollments.studentId,sub),eq(enrollments.status,"active"),eq(courses.vehicleType,car.type),
          or(isNull(l.vehicleId),eq(l.vehicleId,car.id)),eq(l.id,lesson),eq(l.status,"scheduled"),eq(l.instructorId,car.instructor),gte(l.startsAt,day),lt(l.startsAt,end)))
        .orderBy(asc(l.startsAt)).limit(1).for("update");
      if (!booking) return "No matching lesson today for this instructor and vehicle type.";
      const added = await tx.insert(p).values({lesson:booking.id,vehicle:car.id,student:sub}).onConflictDoNothing().returning();
      return added.length ? "" : "Already checked in or awaiting approval.";
    }
    if (role==="admin" && action==="rotate") {
      await tx.update(v).set({qr:crypto.randomUUID(), qrSecret:newQrSecret()}).where(key);
      return "";
    }
    if (since!==car.assigned?.toISOString()) return "Assignment changed. Refresh and try again.";
    if (role==="admin" && action==="clear" && !car.instructor) {
      await tx.update(v).set({status:"available"}).where(key);
      return "";
    }
    const override = role==="admin" && action==="release";
    if (!override && (role!=="instructor" || car.instructor!==sub)) return "Not your assignment.";
    if (override || action==="cancel") {
      if (!override && onboard) return "End driving and drop off all students first.";
      await tx.delete(p).where(eq(p.vehicle,car.id));
      await tx.update(v).set({instructor:null,assigned:null}).where(key);
      return "";
    }

    const rider = riders.find(r=>r.lesson===lesson);
    if (!rider || repair) return "Check-in no longer available.";
    const match = eq(p.lesson,rider.lesson);
    if ((action==="reject" && !rider.confirmed) || (action==="drop" && rider.confirmed && (!rider.driving || rider.finished))) {
      await tx.delete(p).where(match);
      return "";
    }
    const [booking] = await tx.select().from(l).where(and(eq(l.id,rider.lesson),eq(l.instructorId,sub),eq(l.status,"scheduled"))).for("update");
    if (!booking) return "Lesson no longer scheduled.";
    if (action==="confirm" && !rider.confirmed) {
      if (onboard>=car.capacity) return "No seats available.";
      await tx.update(p).set({confirmed:new Date()}).where(match);
    } else if (action==="start" && rider.confirmed && !rider.driving) {
      if (riders.some(r=>r.driving && !r.finished)) return "Another student is driving.";
      await tx.update(p).set({driving:new Date()}).where(match);
    } else if (action==="finish" && rider.driving && !rider.finished) {
      await tx.update(p).set({finished:new Date()}).where(match);
      await tx.update(l).set({status:"completed"}).where(eq(l.id,rider.lesson));
    } else return "Action unavailable.";
    return "";
  });
}
