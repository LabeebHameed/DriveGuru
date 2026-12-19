import { and, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { startSession } from "@/server/auth/session";

const demoEmail = {
  instructor: "dawn.instructor@driveguru.test",
  student: "yasin.student@driveguru.test",
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ role: string }> }) {
  const host = request.nextUrl.hostname;
  if (process.env.NODE_ENV !== "development" || process.env.DATABASE_URL ||
      (host !== "localhost" && host !== "127.0.0.1")) {
    return new Response(null, { status: 404 });
  }

  const { role } = await params;
  if (role !== "instructor" && role !== "student") return new Response(null, { status: 404 });

  const db = await getDb();
  const [demo] = await db.select({ id: users.id, role: users.role }).from(users)
    .where(and(eq(users.email, demoEmail[role]), eq(users.role, role)));
  if (!demo) return new Response("Demo account unavailable.", { status: 404 });

  await startSession(demo);
  const target = request.nextUrl.searchParams.get("tab") === "profile" ? "/" + role + "/profile"
    : role === "student" ? "/student/home"
    : request.nextUrl.searchParams.get("tab") === "vehicle" ? "/instructor?tab=vehicle" : "/instructor";
  return NextResponse.redirect(new URL(target, request.url), {
    headers: { "Cache-Control": "no-store" },
  });
}
