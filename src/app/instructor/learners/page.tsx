import Link from "next/link";
import { ChevronLeft, Search } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { initials } from "@/features/instructor/route-view";
import { searchLearners } from "@/features/instructor/learners";
import { requireRole } from "@/server/auth/session";
import { Header } from "../header";
import { DrivingNav } from "@/components/shell/driving-nav";

export const metadata = { title: "Find a learner" };
export const dynamic = "force-dynamic";

export default async function Learners({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { sub } = await requireRole("instructor");
  const { q: raw } = await searchParams;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80) ?? "";
  const db = await getDb();
  const [me] = await db.select({ name: users.name }).from(users).where(eq(users.id, sub));
  const learners = await searchLearners(q);
  return <>
    <Header name={me?.name ?? ""} />
    <DrivingNav role="instructor" active="Home" />
    <main className="grid gap-3">
      <div className="route-heading">
        <Link href="/instructor" aria-label="Back to my route" className="mr-1 grid size-11 shrink-0 place-items-center rounded-full bg-card"><ChevronLeft size={18} /></Link>
        <h1 className="flex-1">Find a learner</h1>
      </div>
      <form role="search" className="flex h-[46px] items-center gap-2 rounded-full border bg-card px-4">
        <Search size={15} className="text-muted-foreground" aria-hidden="true" />
        <input name="q" defaultValue={q} placeholder="Name or phone number" aria-label="Search learners" autoComplete="off" autoFocus={!q}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        <button className="h-7 rounded-full bg-foreground px-3 text-xs font-medium text-background">Search</button>
      </form>
      {!learners.length ? <p className="py-6 text-center text-sm text-muted-foreground">{q ? `No learners match “${q}”.` : "No active learners yet."}</p> :
        <ul className="panel p-1.5">
          {learners.map((l) => <li key={l.id}>
            <Link href={`/instructor/learners/${l.id}`} className="flex min-h-[54px] items-center gap-3 rounded-[18px] px-2 text-[13px] active:bg-background">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{initials(l.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{l.course ?? "No active course"}{l.phone ? " · " + l.phone : ""}</span>
              </span>
            </Link>
          </li>)}
        </ul>}
    </main>
  </>;
}
