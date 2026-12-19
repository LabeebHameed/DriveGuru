import { CalendarDays, Clock3 } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { getInstructorProfile } from "@/features/instructor/profile";
import { ProfileLayout, Metrics } from "@/components/shell/profile";
import { Header } from "../header";
import { DrivingNav } from "@/components/shell/driving-nav";

export const metadata = { title: "Instructor profile" };

const shifts = { morning: "Morning · 6:00–13:00", evening: "Evening · 13:00–20:00", both: "Full day · 6:00–20:00" };
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const short = (ymd: string) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

export default async function Profile() {
  const { sub } = await requireRole("instructor");
  const now = new Date();
  const { user, stats, leave } = await getInstructorProfile(sub, now);
  const month = now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });
  const peak = Math.max(1, ...stats.week);
  return <>
    <Header name={user.name}/>
    <DrivingNav role="instructor"/>
    <main>
      <div className="route-heading"><h1>My profile</h1></div>
      <ProfileLayout user={user} role="Instructor">
        <section className="panel">
          <div className="profile-section-title"><h2>Teaching stats</h2><span>{month}</span></div>
          <Metrics items={[
            ["Lessons taught", stats.lessons], ["Hours on the road", stats.hours],
            ["Students", stats.students], ["On-time starts", stats.onTimePct === null ? "—" : stats.onTimePct + "%"],
          ]}/>
          <div className="profile-section-title border-t pt-5"><h3>This week</h3>
            <span>{stats.weekTotal} lesson{stats.weekTotal === 1 ? "" : "s"}</span>
          </div>
          <ol className="lesson-chart" aria-label="Lessons by day">
            {stats.week.map((n, i) => <li key={days[i]} aria-current={i === stats.today ? "date" : undefined}>
              <span>{days[i]}</span>
              <div aria-hidden style={{ height: n ? n / peak * 100 + "px" : 0 }}/>
              <strong>{n}</strong>
            </li>)}
          </ol>
        </section>
        <section className="panel">
          <h2>Schedule</h2>
          <dl className="profile-facts">
            <div><dt><Clock3/>Shift</dt><dd>{user.shift ? shifts[user.shift] : "Not set"}</dd></div>
            <div><dt><CalendarDays/>Upcoming leave</dt><dd>{leave.length ? leave.map(l =>
              <p key={l.from + l.to}>{short(l.from)}{l.from !== l.to && " – " + short(l.to)}</p>
            ) : "None planned"}</dd></div>
          </dl>
        </section>
      </ProfileLayout>
    </main>
  </>;
}
