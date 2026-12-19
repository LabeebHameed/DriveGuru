import Link from "next/link";
import { ChevronLeft, LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { requireRole } from "@/server/auth/session";
import { getInstructorProfile } from "@/features/instructor/profile";
import { initials } from "@/features/instructor/route-view";
import { InstallPill } from "../install";
import { TabBar } from "../tab-bar";

export const metadata = { title: "Instructor profile" };

const shifts = { morning: "Morning · 6:00 to 13:00", evening: "Evening · 13:00 to 20:00", both: "Full day · 6:00 to 20:00" } as const;
const days = ["M", "T", "W", "T", "F", "S", "S"];
const short = (ymd: string) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

export default async function Profile() {
  const { sub } = await requireRole("instructor");
  const now = new Date();
  const { user, stats, leave } = await getInstructorProfile(sub, now);
  const month = now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long" });
  const peak = Math.max(1, ...stats.week);
  const numbers = [
    [String(stats.lessons), "lessons taught"],
    [stats.hours + " h", "on the road"],
    [stats.onTimePct === null ? "—" : stats.onTimePct + "%", "drives started on time"],
    [String(stats.students), "students"],
  ];
  const row = "flex min-h-[50px] items-center justify-between gap-3 border-b py-2 last:border-b-0";
  return <div className="mx-auto min-h-svh max-w-md px-4 pb-28">
    <div className="flex h-16 items-center justify-between pt-2">
      <Link href="/instructor" aria-label="Back" className="grid size-9 place-items-center rounded-full border bg-card"><ChevronLeft size={16}/></Link>
      <InstallPill/>
    </div>
    <header className="flex items-center gap-3 pt-1 pb-4">
      <div className="grid size-[52px] place-items-center rounded-full bg-foreground text-base font-semibold text-background">{initials(user.name)}</div>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold tracking-tight">{user.name}</h1>
        <p className="truncate text-[11px] text-muted-foreground">Instructor · {user.email}{user.phone ? " · " + user.phone : ""}</p>
      </div>
      <form action={logout}>
        <button aria-label="Sign out" title="Sign out" className="grid size-[38px] place-items-center rounded-full border bg-card"><LogOut size={16} aria-hidden="true"/></button>
      </form>
    </header>

    <section aria-label={month + " so far"} className="flex flex-col gap-3.5 rounded-[26px] bg-primary p-4 text-primary-foreground">
      <span className="text-xs opacity-85">{month} so far</span>
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5">
        {numbers.map(([value, label]) => <div key={label}>
          <div className="text-[26px] font-semibold tracking-tight tabular-nums">{value}</div>
          <div className="text-[11px] opacity-85">{label}</div>
        </div>)}
      </div>
    </section>

    <section className="mt-2.5 flex flex-col gap-3 rounded-3xl border bg-card px-4 py-3.5">
      <div className="flex justify-between"><h2 className="font-semibold">This week</h2><span className="text-[11px] text-muted-foreground">{stats.weekTotal} lesson{stats.weekTotal === 1 ? "" : "s"}</span></div>
      <div className="flex h-[84px] items-end gap-2.5">
        {stats.week.map((n, i) => <div key={i} className="flex flex-1 flex-col items-center gap-[5px]">
          <div title={n + " lessons"} style={{ height: Math.max(6, Math.round((n / peak) * 58)) }}
            className={"w-full rounded-[10px] " + (i === stats.today ? "bg-primary" : n ? "bg-accent-tint" : "border border-dashed bg-muted")}/>
          <span className={"text-[10px] " + (i === stats.today ? "font-semibold" : "text-muted-foreground")}>{days[i]}</span>
        </div>)}
      </div>
    </section>

    <section className="mt-2.5 rounded-3xl border bg-card px-4 py-1">
      <div className={row}><span className="text-muted-foreground">Shift</span><span className="font-medium">{user.shift ? shifts[user.shift] : "Not set"}</span></div>
      <div className={row}><span className="text-muted-foreground">Upcoming leave</span>
        <span className="text-right font-medium">{leave.length ? leave.map(l => (l.from === l.to ? short(l.from) : short(l.from) + " to " + short(l.to))).join(", ") : "None planned"}</span></div>
    </section>
    <TabBar/>
  </div>;
}
