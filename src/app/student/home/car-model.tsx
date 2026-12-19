"use client";

import { useState } from "react";
import { Rotate3D } from "lucide-react";

type Vertex = [number, number, number];

// Orthographic projection of a compact hatchback. The viewing angle stays in
// the front quarter so the body panels can be drawn in a fixed depth order.
export function CarModel() {
  const [angle, setAngle] = useState(33);
  const c = Math.cos(angle * Math.PI / 180);
  const s = Math.sin(angle * Math.PI / 180);
  function project([x, y, z]: Vertex) {
    return [135 + x*c + z*s, 109 - y + (z*c - x*s)*0.29].join(",");
  }
  function panel(fill: string, ...vertices: Vertex[]) {
    return <polygon fill={fill} stroke={fill} strokeWidth=".55" strokeLinejoin="round"
      points={vertices.map(project).join(" ")} />;
  }
  function wheel(x: number, z: number) {
    return (
      <g transform={`translate(${project([x,19,z])}) matrix(${c} ${-s*.29} 0 1 0 0)`}>
        <circle r="20" fill="#10191c" />
        <circle r="15" stroke="#38444b" strokeWidth="2" fill="#171f24" />
        {Array.from({length: 8}, (_, i) =>
          <path key={i} transform={`rotate(${45*i})`} d="M-2 0 L-1 -13 L3 -13 L2 0Z" fill="#c0ced1" />)}
        <circle r="4.5" fill="#65777c" stroke="#edf5f6" />
      </g>
    );
  }

  return (
    <div className="relative rounded-2xl bg-linear-to-b from-[#f6f8f8] to-[#e6edeb]">
      <svg className="mx-auto block w-full max-w-56" viewBox="0 0 270 162" role="img" aria-label="3D hatchback preview">
        <ellipse cx="136" cy="114" rx="104" ry="25" fill="#172f29" opacity=".15" transform="rotate(-8 136 114)" />
        {wheel(-65,-37)}
        {wheel(65,-37)}
        {panel("#132627",[-102,12,-40],[100,12,-40],[100,12,40],[-102,12,40])}
        {panel("#11594f",[-102,12,40],[100,12,40],[103,41,40],[96,52,40],[-47,48,40],[-92,42,40],[-104,33,40])}
        {panel("#208977",[-103,32,40],[102,35,40],[103,41,40],[96,52,40],[-47,48,40],[-92,42,40])}
        {panel("#59baa1",[-92,42,40],[-47,48,40],[-47,48,-40],[-92,42,-40])}
        {panel("#253941",[-47,48,-40],[-47,48,40],[-9,76,33],[-9,76,-33])}
        {panel("#42626b",[-44,49,-36],[-44,49,36],[-11,74,31],[-11,74,-31])}
        {panel("#6d8d91",[-44,49,-36],[-44,49,-25],[-11,74,4],[-11,74,-31])}
        {panel("#85d1bb",[-9,76,-33],[-9,76,33],[66,76,33],[66,76,-33])}
        {panel("#298d79",[-47,48,40],[-9,76,33],[66,76,33],[96,52,40])}
        {panel("#172e35",[-40,50,40],[-7,74,34],[64,74,34],[86,54,40])}
        {panel("#46636c",[-32,52,40],[-5,72,34],[17,72,34],[18,52,40])}
        {panel("#38545d",[24,52,40],[23,72,34],[59,72,34],[69,54,40])}
        {panel("#be3933",[88,51,40],[103,41,40],[101,34,40],[92,39,40])}
        {panel("#0a3c39",[-102,12,-40],[-102,12,40],[-104,33,40],[-92,42,40],[-92,42,-40],[-104,33,-40])}
        {panel("#228271",[-104,33,-40],[-104,33,40],[-92,42,40],[-92,42,-40])}
        {panel("#101e23",[-104,16,-23],[-104,16,23],[-104,32,29],[-104,32,-29])}
        {panel("#f4f7ee",[-105,18,-13],[-105,18,13],[-105,24,13],[-105,24,-13])}
        {([-1,1] as const).map(side =>
          <g key={side}>
            {panel("#efffff",[-104,33,side*37],[-104,32,side*23],[-96,39,side*32],[-94,40,side*39])}
          </g>)}
        {panel("#a5c6bd",[-103,12,-39],[-103,12,39],[-103,15,39],[-103,15,-39])}
        <g transform={`translate(${project([0,0,41])}) matrix(${c} ${-s*.29} 0 -1 0 0)`}>
          <path d="M21 50V16H-37L-40 46 M21 16H43L74 49" stroke="#0d5048" fill="none" />
          <path d="M5 44h10 M52 45h10" stroke="#b5ded4" strokeWidth="2" strokeLinecap="round" />
          <rect x="-40" y="47" width="16" height="7" rx="3" fill="#163a3b" />
        </g>
        {wheel(-65,43)}
        {wheel(65,43)}
      </svg>
      <label className="flex items-center justify-center gap-2 pb-2 text-primary">
        <Rotate3D size={15} />
        <input aria-label="Rotate car" type="range" min="10" max="68" value={angle}
          onChange={event => setAngle(Number(event.target.value))} className="h-6 w-24 cursor-pointer accent-primary" />
      </label>
    </div>
  );
}
