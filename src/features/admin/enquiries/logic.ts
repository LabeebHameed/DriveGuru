export const LEAD_SOURCES = ["call", "walk_in", "whatsapp", "website", "referral"] as const;
export const LEAD_STATUSES = ["new", "contacted", "trial_booked", "converted", "lost"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const SOURCE_LABELS: Record<LeadSource, string> = { call: "Call", walk_in: "Walk-in", whatsapp: "WhatsApp", website: "Website", referral: "Referral" };
export const STATUS_LABELS: Record<LeadStatus, string> = { new: "New", contacted: "Contacted", trial_booked: "Trial booked", converted: "Converted", lost: "Lost" };
export const VEHICLE_LABELS = { two_wheeler: "Two-wheeler", car: "Car" } as const;

/** Open leads still in the pipeline (not converted or lost). */
export const isOpen = (status: string) => status !== "converted" && status !== "lost";

/** Follow-up due state against a YYYY-MM-DD "today". Closed leads never show up. */
export function followUpBucket(lead: { followUpOn: string | null; status: string }, today: string): "overdue" | "today" | null {
  if (!lead.followUpOn || !isOpen(lead.status)) return null;
  if (lead.followUpOn < today) return "overdue";
  return lead.followUpOn === today ? "today" : null;
}

/** Local start time of a lesson from a form's date and time inputs. */
export function slotStart(date: string, time: string): Date {
  return new Date(`${date}T${time}:00`);
}
