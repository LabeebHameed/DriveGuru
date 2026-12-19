import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MobileShell } from "@/components/shell/mobile-shell";
import { getTodaysLessons } from "@/features/instructor/queries";
import { formatTime } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Today" };
export const dynamic = "force-dynamic";

export default async function InstructorPage() {
  const session = await requireRole("instructor");
  const todays = await getTodaysLessons(session.sub);

  return (
    <MobileShell home="/instructor">
      <h1 className="mb-3 text-lg font-medium">Today</h1>
      {todays.length === 0 ? (
        <p className="text-sm text-muted-foreground">No lessons today.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {todays.map((l) => (
            <li key={l.id}>
              <Card size="sm">
                <CardContent className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{l.student}</div>
                    <div className="text-muted-foreground">{formatTime(l.startsAt)}</div>
                  </div>
                  <Badge variant={l.status === "completed" ? "secondary" : "outline"}>
                    {l.status.replace("_", " ")}
                  </Badge>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </MobileShell>
  );
}
