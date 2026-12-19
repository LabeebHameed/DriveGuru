import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { homeForRole } from "@/server/auth/roles";
import { getSession } from "@/server/auth/session";
import { LoginForm } from "../login-form";

export const metadata = { title: "Instructor sign in" };

export default async function InstructorLogin() {
  const session = await getSession();
  if (session) redirect(homeForRole(session.role));

  return (
    <main className="grid min-h-svh place-items-center p-5">
      <section className="w-full max-w-sm rounded-3xl border bg-card p-6 shadow-sm sm:p-8 [&_button]:min-h-12 [&_input]:h-12 [&_input]:text-base">
        <Logo className="mb-10" />
        <h1 className="text-2xl font-semibold tracking-tight">Instructor sign in</h1>
        <p className="mt-1 mb-7 text-sm text-muted-foreground">
          Sign in to see your routes and lessons.
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
