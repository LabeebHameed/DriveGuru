import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ChevronLeft, Phone } from "lucide-react";
import { z } from "zod";
import { getStudentProgress } from "@/app/api/_lib/progress";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { getLearnerPage } from "@/features/instructor/learners";
import { needsWorkText, skillLabel } from "@/features/instructor/notes";
import { initials } from "@/features/instructor/route-view";
import { formatDateTime } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { Header } from "../../header";
import { DrivingNav } from "@/components/shell/driving-nav";

export const metadata = { title: "Learner" };
export const dynamic = "force-dynamic";

const card = "panel px-4 py-3.5";

export default async function Learner({ params }: { params: Promise<{ id: string }> }) {
  const { sub } = await requireRole("instructor");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const now = new Date();
  const [page, progress] = await Promise.all([getLearnerPage(id, now), getStudentProgress(id)]);
  if (!page || !progress) notFound();
  const db = await getDb();
  const [me] = await db.select({ name: users.name }).from(users).where(eq(users.id, sub));
  const { student, upcoming } = page;
  const { lessons, skills, recentNotes, course } = progress;
  const sorted = [...skills].sort((a, b) => a.average - b.average);
  return <>
    <Header name={me?.name ?? ""} />
    <DrivingNav role="instructor" active="Home" />
    <main className="grid gap-2.5">
      <div className="flex items-center gap-3">
        <Link href="/instructor/learners" aria-label="Back to search" className="grid size-11 shrink-0 place-items-center rounded-full bg-card"><ChevronLeft size={18} /></Link>
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-foreground text-sm font-semibold text-background">{initials(student.name)}</div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight">{student.name}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{course ? course.name : "No course"}</p>
        </div>
        {student.phone && <a href={`tel:${student.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${student.name}`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Phone size={16} aria-hidden="true" /></a>}
      </div>

      <section className="grid grid-cols-3 gap-2 rounded-[26px] bg-primary p-4 text-primary-foreground" aria-label="Lessons">
        {[[String(lessons.done), "done"], [lessons.left === null ? "—" : String(lessons.left), "left"], [String(lessons.scheduled), "booked"]].map(([v, l]) =>
          <div key={l}><div className="text-[26px] font-semibold tracking-tight tabular-nums">{v}</div><div className="text-[11px] opacity-85">{l}</div></div>)}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Contact</h2>
        <p className="mt-1 text-sm text-ink-2">{student.phone ? <a href={`tel:${student.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-2">{student.phone}</a> : "No phone on file"}</p>
      </section>

      <section className={card}>
        <h2 className="font-semibold">Skills</h2>
        <p className="mt-0.5 text-[12px] text-muted-foreground">{needsWorkText(skills)}</p>
        {sorted.length > 0 && <ul className="mt-2.5 grid gap-2">
          {sorted.map((s) => <li key={s.skill} className="flex items-center gap-2.5 text-[13px]">
            <span className="w-32 shrink-0 truncate">{skillLabel(s.skill)}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(s.average / 5) * 100}%` }} /></span>
            <span className="w-7 text-right text-[11px] tabular-nums text-muted-foreground">{s.average.toFixed(1)}</span>
          </li>)}
        </ul>}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Recent lesson notes</h2>
        {!recentNotes.length ? <p className="mt-1 text-sm text-muted-foreground">No notes yet.</p> :
          <ul className="mt-2 divide-y">
            {recentNotes.map((n) => <li key={n.lessonId} className="py-2.5 text-[13px] first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2"><span className="font-medium">{formatDateTime(n.at)}</span>
                <span className="text-[11px] text-muted-foreground">{n.instructor} · {n.overall}/5</span></div>
              {Object.keys(n.skills).length > 0 && <p className="mt-0.5 text-[11px] text-muted-foreground">{Object.entries(n.skills).map(([k, v]) => `${skillLabel(k)} ${v}`).join(" · ")}</p>}
              {n.remarks && <p className="mt-1 text-ink-2">{n.remarks}</p>}
            </li>)}
          </ul>}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Upcoming lessons</h2>
        {!upcoming.length ? <p className="mt-1 text-sm text-muted-foreground">Nothing booked.</p> :
          <ul className="mt-2 divide-y">
            {upcoming.map((l) => <li key={l.id} className="flex items-center justify-between gap-2 py-2.5 text-[13px] first:pt-0 last:pb-0">
              <span className="font-medium">{formatDateTime(l.startsAt)}</span>
              <span className="text-[11px] text-muted-foreground">{l.durationMinutes} min · {l.instructor}</span>
            </li>)}
          </ul>}
      </section>
    </main>
  </>;
}
