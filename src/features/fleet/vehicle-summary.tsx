import Link from "next/link";
import { ArrowUpRight, Fuel, TriangleAlert, Wrench } from "lucide-react";
import type { Papers } from "@/features/instructor/papers-query";
import { VehiclePortrait } from "./vehicle-portrait";

export function Status({ label }: { label: string }) {
  const tone = label === "Available" ? "text-emerald-700 dark:text-emerald-300"
    : label === "On road" ? "text-primary" : label === "In repair" ? "text-warn" : "text-bad";
  return <span className={"inline-flex shrink-0 items-center gap-1.5 text-xs font-medium " + tone}>
    <span className="size-1.5 rounded-full bg-current" />{label}
  </span>;
}

export function VehicleSummary({ vehicle, papers, onboard, details = false }: {
  vehicle: { id: string; type: string; name: string; reg: string; label: string; capacity: number };
  papers?: Papers["items"];
  onboard?: number;
  details?: boolean;
}) {
  const base = "/instructor/vehicle?id=" + vehicle.id;
  return <section className="panel grid gap-4 p-4">
    <div className="flex items-center justify-between gap-2">
      <Status label={vehicle.label}/>
      {details && <Link className="-my-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium hover:underline" href={base}>
        Details <ArrowUpRight size={16}/>
      </Link>}
    </div>
    <div className="vehicle-stage"><VehiclePortrait type={vehicle.type} name={vehicle.name}/></div>
    <div>
      <h2 className="text-xl font-semibold tracking-tight">{vehicle.name}</h2>
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <span>{vehicle.reg}</span>
        {onboard !== undefined && <span>{onboard} of {vehicle.capacity} seats occupied</span>}
      </div>
    </div>
    {papers && <dl className="vehicle-papers">
      {papers.map(item => <div key={item.label}>
        <dt>{item.label}</dt>
        <dd className={item.tone === "warn" ? "text-warn" : ""}>{item.text}</dd>
      </div>)}
    </dl>}
    <div className="vehicle-actions">
      <Link href={base + "&kind=Fuel%20expense"}><Fuel/>Log fuel</Link>
      <Link href={base + "&kind=Maintenance%20expense"}><Wrench/>Service</Link>
      <Link href={base + "&kind=Vehicle%20remarks"}><TriangleAlert/>Report issue</Link>
    </div>
  </section>;
}
