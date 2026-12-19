import { requireRole } from "@/server/auth/session";
import { FleetDashboard } from "@/features/admin/dashboard/dashboard";

export const metadata = { title: "Dashboard" };

export default async function AdminPage() {
  await requireRole("admin");
  return <FleetDashboard />;
}
