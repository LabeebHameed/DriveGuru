import { apiAuth } from "@/server/auth/api";
import { metricsToCsv } from "@/features/admin/reports/csv";
import { getMetrics } from "@/features/admin/reports/metrics";
import { parseRange } from "@/features/admin/reports/range";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await apiAuth(["admin"]);
  if (auth instanceof Response) return auth;
  const range = parseRange(new URL(request.url).searchParams.get("range"), "month");
  const csv = metricsToCsv(await getMetrics(range));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="driveguru-${range}-report.csv"`,
    },
  });
}
