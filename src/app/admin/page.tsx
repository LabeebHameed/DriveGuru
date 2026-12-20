import { requireRole } from "@/server/auth/session";
import { dashboardData } from "@/features/admin/dashboard/data";
import { LiveDashboard } from "@/features/admin/dashboard/live-dashboard";
import { FleetDashboard } from "@/features/admin/dashboard/dashboard";

export const metadata = { title: "Dashboard" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireRole("admin");
  if ((await searchParams).simulation === "1") return <FleetDashboard />;
  return <LiveDashboard initial={await dashboardData()} />;
}
