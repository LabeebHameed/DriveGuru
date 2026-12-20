import { and, eq, gt, lte, ne, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { pickupPrompts as prompts } from "@/db/schema";

export type Pickup = {
  vehicleId: string;
  assigned: string;
  label: string;
  // Ordered [longitude, latitude] pairs from the vehicle to the waiting point.
  route: [number, number][];
  model: string;
  registration: string;
};

type Prompt = typeof prompts.$inferSelect;
type Invitation = Pick<Prompt, "student" | "lesson" | "instructor" | "name" | "pickup">;
const minute = 60_000;
const toClient = (row?: Prompt) => row && { ...row, expires: row.expires.getTime() };

export const checkIns = {
  async clear(student: string, id: string) {
    const db = await getDb();
    await db.delete(prompts).where(and(eq(prompts.student, student), eq(prompts.id, id)));
  },

  async current(student: string, client?: Pick<Db, "select">) {
    const db = client ?? await getDb();
    const [row] = await db.select().from(prompts)
      .where(and(eq(prompts.student, student), gt(prompts.expires, new Date())));
    return toClient(row);
  },

  async send(input: Invitation, arrived: boolean) {
    const db = await getDb();
    const now = new Date();
    const values = {
      ...input, phase: arrived ? "prompt" as const : "waiting" as const,
      expires: new Date(now.getTime() + (arrived ? 5 : 10) * minute),
    };
    // A delayed nearby ping must never downgrade an arrival or reset an accepted scan.
    const [created] = await db.insert(prompts).values(values).onConflictDoUpdate({
      target: prompts.student,
      set: { ...values, id: sql`excluded.id` },
      setWhere: or(
        lte(prompts.expires, now), eq(prompts.phase, "declined"),
        arrived ? eq(prompts.phase, "waiting") : undefined,
        ne(prompts.lesson, input.lesson), ne(prompts.instructor, input.instructor),
        sql`${prompts.pickup}->>'assigned' <> ${input.pickup.assigned}`,
        sql`${prompts.pickup}->>'vehicleId' <> ${input.pickup.vehicleId}`,
      ),
    }).returning({ id: prompts.id });
    return !!created;
  },

  async answer(student: string, id: string, yes: boolean) {
    const db = await getDb();
    const now = new Date();
    const [row] = await db.update(prompts)
      .set(yes ? { phase: "ready", expires: new Date(now.getTime() + 5 * minute) } : { phase: "declined" })
      .where(and(eq(prompts.student, student), eq(prompts.id, id), eq(prompts.phase, "prompt"), gt(prompts.expires, now)))
      .returning();
    return toClient(row);
  },
};
