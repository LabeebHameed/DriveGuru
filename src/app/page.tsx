import { redirect } from "next/navigation";
import { homeForRole } from "@/server/auth/roles";
import { getSession } from "@/server/auth/session";

/** Sends each visitor to their role's home, or to /login. */
export default async function Home() {
  const session = await getSession();
  redirect(session ? homeForRole(session.role) : "/login");
}
