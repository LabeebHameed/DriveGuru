import { daysBetween } from "@/server/licence/dates";

/** Vehicle papers and service dates: pure traffic-light logic. Dates are YYYY-MM-DD. */

export const DUE_SOON_DAYS = 14;
export const REMINDER_DAYS = 7;

export type PaperStatus = "expired" | "due" | "ok" | "none";

export const PAPER_FIELDS = [
  { key: "insuranceExpiresOn", label: "Insurance" },
  { key: "pucExpiresOn", label: "PUC" },
  { key: "fitnessExpiresOn", label: "Fitness" },
  { key: "nextServiceDueOn", label: "Next service" },
] as const;

export type PaperKey = (typeof PAPER_FIELDS)[number]["key"];
export type PaperDates = Record<PaperKey, string | null>;

export function paperStatus(expiresOn: string | null | undefined, today: string, within = DUE_SOON_DAYS): PaperStatus {
  if (!expiresOn) return "none";
  const days = daysBetween(today, expiresOn);
  if (days < 0) return "expired";
  return days <= within ? "due" : "ok";
}

export type DueItem = { vehicleId: string; vehicle: string; paper: PaperKey; label: string; date: string; days: number; status: "expired" | "due" };

/** Every paper that is overdue or due within `within` days, most urgent first. */
export function dueItems(vehicles: ({ id: string; name: string } & PaperDates)[], today: string, within = DUE_SOON_DAYS): DueItem[] {
  const out: DueItem[] = [];
  for (const v of vehicles) {
    for (const f of PAPER_FIELDS) {
      const date = v[f.key];
      const status = paperStatus(date, today, within);
      if (!date || (status !== "expired" && status !== "due")) continue;
      out.push({ vehicleId: v.id, vehicle: v.name, paper: f.key, label: f.label, date, days: daysBetween(today, date), status });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

export type BreakdownStat = { vehicleId: string; repairCostInr: number | null };

/** Vehicles ranked by breakdown count, then repair cost. */
export function rankBreakdowns(rows: BreakdownStat[]): { vehicleId: string; count: number; repairCostInr: number }[] {
  const by = new Map<string, { vehicleId: string; count: number; repairCostInr: number }>();
  for (const r of rows) {
    const e = by.get(r.vehicleId) ?? { vehicleId: r.vehicleId, count: 0, repairCostInr: 0 };
    e.count += 1;
    e.repairCostInr += r.repairCostInr ?? 0;
    by.set(r.vehicleId, e);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || b.repairCostInr - a.repairCostInr);
}

/** Running cost per km from fuel + service entries that carry an odometer reading; null without a usable range. */
export function costPerKm(entries: { odometerKm: number | null; costInr: number }[]): number | null {
  const withOdo = entries.filter((e): e is { odometerKm: number; costInr: number } => e.odometerKm != null);
  if (withOdo.length < 2) return null;
  const readings = withOdo.map((e) => e.odometerKm);
  const km = Math.max(...readings) - Math.min(...readings);
  if (km <= 0) return null;
  return withOdo.reduce((s, e) => s + e.costInr, 0) / km;
}
