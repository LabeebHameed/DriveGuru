import { notFound } from "next/navigation";
import { env } from "@/server/env";

export default function PreviewClosed() {
  if (!env.adminPreview) notFound();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-neutral-900 text-white">
      <h1 className="text-2xl font-medium">Signed out of DriveGuru</h1>
      <a className="rounded-full bg-white px-5 py-3 text-sm text-neutral-900" href="/admin">Resume preview</a>
    </main>
  );
}
