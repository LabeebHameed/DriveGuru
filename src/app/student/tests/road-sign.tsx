import type { Sign } from "@/features/student/practice";

const signs = {
  stop: <><path d="M30 2H70L98 30V70L70 98H30L2 70V30Z" fill="#c51723" />
    <path d="M32 7H68L93 32V68L68 93H32L7 68V32Z" fill="none" stroke="white" strokeWidth="3" />
    <text x="50" y="61" textAnchor="middle" fontWeight="bold" fontSize="31" fill="white">STOP</text></>,
  entry: <><circle cx="50" cy="50" r="48" fill="#c51723" /><path fill="white" d="M13 40H87V60H13Z" /></>,
  yield: <path d="M7 12H93L50 89Z" fill="white" stroke="#c51723" strokeWidth="9" strokeLinejoin="round" />,
  speed: <><circle cx="50" cy="50" r="44" stroke="#c51723" strokeWidth="9" fill="white" />
    <text x="50" y="68" fontWeight="bold" textAnchor="middle" fontSize="51" fill="black">40</text></>,
  parking: <><circle cx="50" cy="50" r="44" stroke="#c51723" strokeWidth="9" fill="#13429b" />
    <path d="M18 18L82 82" stroke="#c51723" strokeWidth="9" /></>,
  right: <><circle cx="50" cy="50" r="48" fill="#13429b" /><path d="M16 42H55V23L85 50L55 77V58H16Z" fill="white" /></>,
};

const descriptions = {
  stop: "Red octagon marked STOP", entry: "Red disc with a horizontal white bar",
  yield: "Inverted white triangle with a red border", speed: "40 inside a red ring",
  parking: "Blue disc with a red border and diagonal slash", right: "Blue circle with a white arrow pointing right",
};

export function RoadSign({ sign, size = 100 }: { sign: Sign; size?: number }) {
  return <svg className="mx-auto my-2" role="img" aria-label={descriptions[sign]} width={size} height={size} viewBox="0 0 100 100">{signs[sign]}</svg>;
}
