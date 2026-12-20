import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { homeForRole } from "@/server/auth/roles";
import { getSession } from "@/server/auth/session";
import { env } from "@/server/env";
import { DriveScene } from "./drive-scene";
import { LoginForm } from "./drive-login-form";
import "./login.css";

export const metadata = { title: "Sign in" };
export const viewport = { themeColor: "#151515" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect(homeForRole(session.role));
  if (env.adminPreview) redirect("/login/preview");

  return (
    <main className="login-page">
      <Logo className="login-brand" />
      <section className="login-panel" aria-labelledby="login-title">
        <h1 id="login-title">Welcome back</h1>
        <p className="login-intro">Sign in to your DriveGuru account.</p>
        <LoginForm />
      </section>
      <DriveScene />
    </main>
  );
}
