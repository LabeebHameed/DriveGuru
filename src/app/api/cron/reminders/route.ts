import { sendDayBeforeReminders } from "@/server/scheduling/reminders";

export const dynamic = "force-dynamic";

/** Day-before lesson reminders. Excluded from the session proxy; guarded by CRON_SECRET when it is set. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    return Response.json({ error: "Reminder job is disabled" }, { status: 503 });
  }
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json(await sendDayBeforeReminders(new Date()));
}
