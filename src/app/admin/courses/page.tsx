import { AdminShell } from "@/components/shell/admin-shell";
import { CourseForm } from "@/features/admin/courses/course-form";
import { listCourses } from "@/features/admin/courses/queries";
import { Empty } from "@/features/admin/ui";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Courses" };
export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  await requireRole("admin");
  const courses = await listCourses();
  return (
    <AdminShell title="Courses & settings">
      <h2 className="mb-5 text-2xl font-semibold tracking-tight sm:text-[28px]">Course catalogue <span className="text-base font-normal text-muted-foreground">({courses.length})</span></h2>
      <div className="flex flex-col gap-3">{courses.length ? courses.map((c) => <CourseForm key={c.id} course={c} />) : <Empty>No courses yet.</Empty>}</div>
    </AdminShell>
  );
}
