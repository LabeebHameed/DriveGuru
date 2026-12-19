import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminShell } from "@/components/shell/admin-shell";
import { getAdminStats } from "@/features/admin/queries";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireRole("admin");
  const stats = await getAdminStats();
  const cards = [
    { label: "Students", value: stats.students },
    { label: "Instructors", value: stats.instructors },
    { label: "Lessons today", value: stats.lessonsToday },
    { label: "Vehicles", value: stats.vehicles },
  ];

  return (
    <AdminShell>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader>
              <CardTitle className="text-muted-foreground">{c.label}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">{c.value}</CardContent>
          </Card>
        ))}
      </div>
    </AdminShell>
  );
}
