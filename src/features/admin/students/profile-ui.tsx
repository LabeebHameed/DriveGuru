import { cn } from "@/lib/utils";

/** Shared look of the student profile card (view, edit and enrol). */

/** View values and edit inputs share this box, so switching modes does not move anything. */
export const box = "flex h-8 w-full min-w-0 items-center rounded-lg border px-2 text-sm";
export const field = `${box} border-input bg-input/30 outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-ring`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export function Item({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("admin-profile-field flex min-w-0 flex-col", className)}>
      <span className="px-[9px] text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** One section row under the profile (Enrolment, Documents, Licence, Payments…): label on the left, content to the right. */
export function CardRow({ label, actions, children }: { label: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {actions}
      </div>
      {children}
    </div>
  );
}
