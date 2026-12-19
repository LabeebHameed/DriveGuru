
import { axes, grade, keys, type Scores } from "./model";

function point(i: number, radius: number) {
  const angle = i * Math.PI * 2 / 5;
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius] as const;
}

export function Wheel({ ratings }: { ratings: Scores | null }) {

  return <svg viewBox="-160 -160 320 320" className="mx-auto aspect-square w-full shrink-0" aria-hidden="true">
    <circle r="158" fill="var(--muted)"/>
    <circle r="103" fill="var(--card)" stroke="var(--border)"/>
    {[20,40,60,80,100].map(r => <circle key={r} r={r} fill="none" stroke="var(--primary)" opacity={r===100 ? 1 : .25}/>)}
    {ratings && <polygon points={keys.map((k,i)=>point(i, ratings[k]*20).join(",")).join(" ")}
      fill="var(--primary)" fillOpacity=".22" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round"/>}
    {keys.map((key,i) => {
      const [x,y] = point(i,118);
      const [tx,ty] = point(i,139);
      return <g key={key} fill="var(--foreground)" textAnchor="middle" fontWeight="600">
        <g transform={`rotate(${i*72})`} stroke="var(--foreground)" opacity=".3" strokeWidth="1">
          <path d="M0 0V-103 M-3 -20h6 M-3 -40h6 M-3 -60h6 M-3 -80h6"/>
        </g>
        <text x={x} y={y+8} fontSize="23">{ratings ? grade(ratings[key]) : "–"}</text>
        <text transform={`translate(${tx} ${ty}) rotate(${i*72 - (i===2 || i===3 ? 180 : 0)})`}
          y="4" fontSize="13">{axes[key]}</text>
        {ratings && <circle cx={point(i,ratings[key]*20)[0]} cy={point(i,ratings[key]*20)[1]} r="3.4" stroke="var(--card)" fill="var(--primary)"/>}
      </g>;
    })}
    <circle r="3" fill="var(--foreground)"/>
  </svg>;
}
