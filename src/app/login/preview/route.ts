import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { homeForRole } from "@/server/auth/roles";
import { getSession, startSession } from "@/server/auth/session";
import { env } from "@/server/env";

export async function GET(request: Request) {
  const { hostname } = new URL(request.url);
  if (!env.adminPreview || !["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    notFound();
  }

  const session = await getSession();
  if (session) redirect(homeForRole(session.role));

  const db = await getDb();
  const [admin] = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(and(eq(users.email, "admin@driveguru.test"), eq(users.role, "admin")))
    .limit(1);

  if (!admin) {
    return new Response("Seed the local database to open the admin preview.", { status: 503 });
  }

  await startSession(admin);
  redirect("/admin");
}
