import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, Table } from "@/features/admin/ui";
import { formatYmd } from "@/lib/format";
import { deleteLeave } from "./actions";
import type { upcomingLeave } from "./queries";

export function LeaveList({ rows, showInstructor = true }: { rows: Awaited<ReturnType<typeof upcomingLeave>>; showInstructor?: boolean }) {
  if (!rows.length) return <Empty>No upcoming leave.</Empty>;
  return (
    <Table>
      <thead>
        <tr>
          {showInstructor ? <th>Instructor</th> : null}
          <th>From</th>
          <th>To</th>
          <th>Reason</th>
          <th>Scheduled lessons</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {rows.map(({ leave, instructorName, affectedLessons }) => (
          <tr key={leave.id}>
            {showInstructor ? <td>{instructorName}</td> : null}
            <td>{formatYmd(leave.fromDate)}</td>
            <td>{formatYmd(leave.toDate)}</td>
            <td>{leave.reason ?? "—"}</td>
            <td>
              {affectedLessons ? (
                <Link href={`/admin/schedule?date=${leave.fromDate}`} className="text-destructive underline underline-offset-4">
                  {affectedLessons} to reassign
                </Link>
              ) : (
                "None"
              )}
            </td>
            <td className="text-right">
              <form action={deleteLeave}>
                <input type="hidden" name="leaveId" value={leave.id} />
                <Button type="submit" size="xs" variant="ghost">
                  Remove
                </Button>
              </form>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
