"use client"

import { useState, useSyncExternalStore } from "react"
import { formatInr } from "@/lib/format"
import type { Metrics } from "./metrics"

const compact = () => matchMedia("(max-width: 720px)").matches
function subscribe(callback: () => void) {
  const query = matchMedia("(max-width: 720px)")
  query.addEventListener("change", callback)
  return () => query.removeEventListener("change", callback)
}

export function Trend({points}: {points: Metrics["trend"]}) {
  const phone = useSyncExternalStore(subscribe, compact, () => false)
  if (!phone || points.length < 10) return <Plot points={points} />
  const weeks = []
  for (let i = 0; i < points.length; i += 7) {
    const days = points.slice(i, i+7)
    const first = days[0]!.label.split(" ")[0]
    const last = days.at(-1)!.label.split(" ")[0]
    weeks.push({
      label: first === last ? first! : first + "–" + last,
      billed: days.reduce((sum,d) => sum+d.billed,0),
      collected: days.reduce((sum,d) => sum+d.collected,0),
    })
  }
  return <Plot key="weeks" points={weeks} />
}

function Plot({points}: {points: Metrics["trend"]}) {
  const [selected,setSelected] = useState(() => Math.max(0,points.findLastIndex(p => p.billed || p.collected)))
  const point = points[selected]
  const max = Math.max(...points.flatMap(p => [p.billed,p.collected]))
  const scale = Math.ceil(max / 400) * 400
  return <section>
    <h2>Billed vs collected</h2>
    {point && max > 0 ? <>
      <div className="readout" aria-live="polite">
        <b>{point.label}</b><span>Billed {formatInr(point.billed)}</span><span>Collected {formatInr(point.collected)}</span>
      </div>
      <div className="trend-scroll">
        <div className="trend-plot">
          {[0,1,2,3,4].map(i => <div className="trend-axis" key={i} style={{bottom:i*25+"%"}}>{formatInr(scale*i/4)}</div>)}
          {points.map((p,i) => <button type="button" key={p.label} onMouseEnter={() => setSelected(i)} onFocus={() => setSelected(i)}
            onClick={() => setSelected(i)} aria-pressed={selected === i}
            aria-label={p.label+", billed "+formatInr(p.billed)+", collected "+formatInr(p.collected)}>
            <i style={{height:p.billed/scale*100+"%"}}/><i style={{height:p.collected/scale*100+"%"}}/>
            <small>{points.length > 8 || p.label.includes(" ") ? p.label.split(" ")[0] : p.label.replace(":00","h")}</small>
          </button>)}
        </div>
      </div>
    </> : <p role="status">No invoices or payments in this period.</p>}
  </section>
}
