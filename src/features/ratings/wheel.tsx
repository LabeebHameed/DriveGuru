import { useId } from "react";
import { axes, grade, keys, type Scores } from "./model";

function point(i: number, radius: number) {
  const angle = i * Math.PI * 2 / 5;
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius] as const;
}

export function Wheel({ ratings }: { ratings: Scores | null }) {
  const id = useId();
  const fill = (name: string) => `url(#${id}-${name})`;
  return <svg viewBox="-160 -160 320 320" className="mx-auto aspect-square w-full shrink-0" aria-hidden="true">
    <defs>
      <linearGradient id={id+"-rim"} x2="0" y2="1">
        <stop stopColor="#ffffff"/><stop offset="1" stopColor="#bbd7c8"/>
      </linearGradient>
      <radialGradient id={id+"-field"}>
        <stop stopColor="#f4f4f1"/><stop offset="1" stopColor="#e3f0e8"/>
      </radialGradient>
      <linearGradient id={id+"-ink"} x2="0.8" y2="1">
        <stop stopColor="#3fa574"/><stop offset="1" stopColor="#17603f"/>
      </linearGradient>
    </defs>
    <circle r="157" fill={fill("rim")} stroke="#151515" strokeWidth="3"/>
    <circle r="152" fill="none" stroke="#17603f" strokeOpacity=".65"/>
    <circle r="103" fill={fill("field")} stroke="#151515" strokeWidth="2"/>
    {[20,40,60,80,100].map(r => <circle key={r} r={r} fill="none" stroke="#17603f" opacity={r===100 ? 1 : .25}/>)}
    {ratings && <polygon points={keys.map((k,i)=>point(i, ratings[k]*20).join(",")).join(" ")}
      fill={fill("ink")} fillOpacity=".88" stroke="#0d452c" strokeWidth="2" strokeLinejoin="round"/>}
    {keys.map((key,i) => {
      const [x,y] = point(i,118);
      const [tx,ty] = point(i,139);
      return <g key={key} fill="#151515" textAnchor="middle" fontWeight="800">
        <g transform={`rotate(${i*72})`} stroke="#151515" strokeWidth="1.3">
          <path d="M0 0V-103 M-3 -20h6 M-3 -40h6 M-3 -60h6 M-3 -80h6"/>
        </g>
        <text x={x} y={y+8} fontSize="23">{ratings ? grade(ratings[key]) : "–"}</text>
        <text transform={`translate(${tx} ${ty}) rotate(${i*72 - (i===2 || i===3 ? 180 : 0)})`}
          y="4" fontSize="11.5" letterSpacing=".45">{axes[key].toUpperCase()}</text>
        {ratings && <circle cx={point(i,ratings[key]*20)[0]} cy={point(i,ratings[key]*20)[1]} r="3.4" stroke="#17603f" fill="white"/>}
      </g>;
    })}
    <circle r="3" fill="#151515"/>
  </svg>;
}
