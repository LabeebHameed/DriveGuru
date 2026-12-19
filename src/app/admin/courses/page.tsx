import Link from "next/link";
import { IconCar as CarFront, IconBike as Bike } from "@tabler/icons-react";
import { formatInr } from "@/lib/format";
import { AdminShell } from "@/components/shell/admin-shell";
import { CourseForm } from "@/features/admin/courses/course-form";
import { listCourses } from "@/features/admin/courses/queries";
import { Empty } from "@/features/admin/ui";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Courses & settings" };
export const dynamic = "force-dynamic";

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  await requireRole("admin");
  const courses = await listCourses();
  const { course } = await searchParams;
  const selected = courses.find(c => c.id === course) ?? courses[0];
  return (
    <AdminShell title="Courses & settings">
      {selected ? (
        <div className="admin-courses">
          <nav aria-label="Courses">
            {courses.map(c => {
              const Icon = c.vehicleType === "car" ? CarFront : Bike;
              return (
                <Link key={c.id} href={`/admin/courses?course=${c.id}`} aria-current={c.id === selected.id ? "true" : undefined}>
                  <Icon size={19} />
                  <span>
                    {c.name}
                    <small>{c.active ? formatInr(c.priceInr) : "Inactive"} · {c.lessonCount === null ? "Per lesson" : `${c.lessonCount} lessons`} · {c.lessonMinutes} min</small>
                    <small>{[c.includesPickup && "Pickup",c.includesTheory && "Theory",c.includesLicence && "Licence"].filter(Boolean).join(" · ") || "Lessons only"}</small>
                  </span>
                </Link>
              );
            })}
          </nav>
          <CourseForm key={selected.id} course={selected} />
        </div>
      ) : <Empty>No courses yet.</Empty>}
    </AdminShell>
  );
}
