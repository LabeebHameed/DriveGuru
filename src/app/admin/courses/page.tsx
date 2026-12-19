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
    <AdminShell title="Courses">
      <div className="flex flex-col gap-4">{courses.length ? courses.map((c) => <CourseForm key={c.id} course={c} />) : <Empty>No courses yet.</Empty>}</div>
    </AdminShell>
  );
}
