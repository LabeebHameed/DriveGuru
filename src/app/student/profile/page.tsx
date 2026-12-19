import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { ProfileLayout, Metrics } from "@/components/shell/profile";
import { driverCard } from "@/features/ratings/actions";
import { DriverCard } from "@/features/ratings/card";
import { axes, grade, keys } from "@/features/ratings/model";
import { getStudentProfile } from "@/features/student/profile";
import { getStudentDashboard } from "@/features/student/queries";

export const metadata = { title: "Student profile" };

export default async function Profile() {
  const { sub } = await requireRole("student");
  const [user, course, card] = await Promise.all([getStudentProfile(sub), getStudentDashboard(sub), driverCard()]);
  const minutes = course?.lessons.reduce((total, lesson) =>
    total + (lesson.status === "completed" ? lesson.durationMinutes : 0), 0);
  const ratings = card?.ratings;
  return <ProfileLayout user={user} role="Student">
    {course ? <>
      <section className="panel">
        <div className="profile-section-title">
          <h2>{course.courseName}</h2>
          {course.progress.total !== null && <Link href="/student/progress">Progress <ArrowUpRight size={16}/></Link>}
        </div>
        <Metrics items={[
          ["Lessons done", course.progress.done], ["Minutes driven", minutes],
          ["Per lesson", course.minutes + " min"], course.progress.left === null
            ? ["Plan", "Pay per lesson"] : ["Lessons left", course.progress.left],
        ]}/>
        {!!course.progress.total && <progress className="h-2 w-full" aria-label="Lessons completed"
          value={course.progress.done} max={course.progress.total}/>}
      </section>
      <section className="panel">
        <div className="profile-section-title">
          <h2>Driving skills</h2>
          <DriverCard label="Learner pass" passFirst/>
        </div>
        {ratings ? <>
          <p className="mt-2 text-sm text-muted-foreground">Last rated {card.date} IST</p>
          <dl className="skill-list">{keys.map(key => <div key={key}>
            <dt>{axes[key]}</dt>
            <dd>
              <span aria-hidden>{[1,2,3,4,5].map(n => <i key={n} data-filled={ratings[key] >= n}/>)}</span>
              {grade(ratings[key])}
            </dd>
          </div>)}</dl>
          <p className="mt-4 text-xs text-muted-foreground">Grades range from E (lowest) to A (highest).</p>
        </> : <p className="mt-4 text-sm text-muted-foreground">Your skill grades will appear here after your instructor rates a lesson.</p>}
      </section>
    </> : <p className="panel">No active course. Contact the school to check your enrolment.</p>}
  </ProfileLayout>;
}
