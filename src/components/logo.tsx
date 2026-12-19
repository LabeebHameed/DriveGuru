import { cn } from "@/lib/utils"

/** The DriveGuru mark: a steering-wheel ring with spokes and a primary-coloured hub. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-[22px] shrink-0", className)}
    >
      <circle cx="12" cy="12" r="10" className="stroke-foreground" strokeWidth="2" />
      <path d="M2.5 11h6M15.5 11h6M12 16v6" className="stroke-foreground" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="12" r="3.5" className="fill-primary" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-heading text-lg font-medium tracking-tight">DriveGuru</span>
    </span>
  )
}
