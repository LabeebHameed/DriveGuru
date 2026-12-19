import { useState } from "react";
import { School } from "lucide-react";

export const stops = [
  ["Anu", "Regular", "Park Road", "Lake View", 65, 140, 248, 48],
  ["Ravi", "Refresher", "West End", "East Gate", 80, 70, 300, 81],
  ["Maya", "Regular", "Library", "Market", 145, 47, 298, 153],
  ["Joel", "Regular", "North Park", "Bridge Road", 205, 76, 236, 189],
  ["Sara", "Refresher", "School", "South Park", 104, 208, 160, 170],
] as const;

export function RouteMap({ open }: { open: (index: number) => void }) {
  const [selected, pick] = useState<number | null>(null);
  const stop = selected === null ? undefined : stops[selected];
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card">
      <svg viewBox="0 0 360 245" className="block w-full bg-[#ebeae1]" aria-label="Demo route from the driving school">
        <defs>
          <pattern id="roads" width="83" height="62" patternTransform="rotate(-18)" patternUnits="userSpaceOnUse">
            <path d="M0 0H83V62H0Z M32 0V62 M32 29H83" fill="none" stroke="white" strokeWidth="3" />
          </pattern>
        </defs>
        <path fill="#c9dfbe" d="M0 18L56 0H95L106 33L0 66ZM192 142L267 119L277 153L205 176ZM81 245L158 220L168 245Z"/>
        <path fill="url(#roads)" d="M0 0H360V245H0Z"/>
        <path d="M310 -8Q369 96 336 169T320 260" fill="none" stroke="#b3dce8" strokeWidth="23"/>
        <g fill="none" stroke="white" strokeWidth="9">
          <path d="M-5 187L365 68M-10 98L254 15L370 37M154 -5L235 250M-5 218L365 189"/>
          <path id="loop" d="M104 208L65 140L53 97L80 70L145 47L173 39L185 82L205 76L248 48L288 44L300 81L315 115L298 153L236 189L219 194L207 155L160 170L145 205Z"/>
          <use href="#loop" stroke="#17603f" strokeWidth="5" strokeLinejoin="round"/>
        </g>
        <g fill="#77786c" fontSize="9" textAnchor="middle">
          <text x="117" y="107">WEST END</text><text x="254" y="116">Market</text>
          <text x="204" y="24">North Park</text><text x="27" y="159">Park Rd</text>
        </g>
        {stops.map(([name,,, ,x,y,a,b], i) => (
          <g key={name}><g role="button" tabIndex={0} aria-label={name + " stops"} className="cursor-pointer outline-none focus-visible:[&>circle:first-of-type]:stroke-black"
            onClick={() => pick(selected === i ? null : i)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(selected === i ? null : i); } }}>
            {selected === i && <g fill="none" strokeWidth="4"><circle cx={x} cy={y} r="17" stroke="#269c68"/><circle cx={a} cy={b} r="16" stroke="#ea7736"/></g>}
            <circle cx={x} cy={y} r="12" fill="#17603f" stroke="white" strokeWidth="2"/>
            <text x={x} y={y+4} textAnchor="middle" fontSize="12" fontWeight="bold" fill="white">{i+1}</text>
          </g>
          <g className="cursor-pointer" onClick={() => pick(selected === i ? null : i)}>
            <circle cx={a} cy={b} r="10" fill="white"/>
            <path d={`M${a-4} ${b-4}l8 8m0 -8l-8 8`} stroke="#bd5129" strokeLinecap="round" strokeWidth="3"/>
          </g></g>))}
        <rect x="12" y="195" width="77" height="27" rx="8" fill="#18382b"/>
        <School x="20" y="201" size={15} color="white"/>
        <text x="41" y="213" fontSize="12" fill="white">School</text>
      </svg>
      {stop && selected !== null ? <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs" aria-live="polite">
        <button onClick={() => open(selected)} className="text-left"><b>{stop[0]}</b> · <span className="text-primary">Pickup</span> {stop[2]}<br/><span className="text-orange-700">Drop-off</span> {stop[3]}</button>
        <button aria-label="Close locations" className="p-2 text-lg" onClick={() => pick(null)}>×</button>
      </div> : <div className="flex justify-center gap-6 py-3 text-xs font-medium">
        <span><b className="text-[#259362]">●</b> Pickup</span>
        <span><b className="text-orange-600">✕</b> Drop-off</span>
        <span className="flex items-center gap-1"><i className="h-1 w-5 rounded bg-primary"/>Route</span>
      </div>}
    </div>
  );
}
