import { initials } from "@/features/student/initials";

type Details = {
  name: string;
  course: string;
  completed: number;
  total: number | null;
  serial: string;
  photo: string | null;
};

export function LearnerPass({ profile }: { profile: Details }) {
  const { name, course, completed, total, serial, photo } = profile;
  return <svg viewBox="0 0 320 438" className="size-full" role="img"
    aria-label={`${name}, ${course}, ${completed} lessons completed. Tap to see stats.`}
    fill="currentColor" textAnchor="middle">
    <rect width="320" height="438" fill="var(--accent-tint)"/>
    {/* Mirrored rails, stepped corners and the die-cut portrait border. */}
    {[false, true].map(mirror => <g key={String(mirror)} transform={mirror ? "translate(320 0) scale(-1 1)" : undefined}>
      <path d="M12 0h7v438h-7z M22 0h3v438h-3z M28 0h13v55h119v27H60q-19 0-19 19v18l-13 14z"/>
      <path d="M28 438V305l13 13v66q0 12 12 12h91l11 11v31h-13v-30H41v30z"/>
      <path fill="none" stroke="var(--accent-tint)" d="M34 0v44l5 6v17h40l6 6h10M34 438v-36h94"/>
      <path d="M50 148h12v108l-12 12z M50 147q0-15 16-15h94v11H50z M50 266h110v10H66q-16 0-16-10z"/>
      <path d="M60 137h33v137H60z"/>
      {Array.from({length: 7}, (_,i) => <path key={i} transform={`translate(68 ${149+i*15})`} d="M0 0h12L6 8z" fill="var(--accent-tint)"/>)}
    </g>)}
    <rect x="64" y="20" width="192" height="25" rx="2"/>
    <text x="160" y="37" fill="var(--accent-tint)" fontSize="12" fontWeight="700" letterSpacing="2.2">LEARNER PASS</text>
    <text x="160" y="73" fill="var(--accent-tint)" fontFamily="monospace" fontSize="12" letterSpacing="1.5">DG–{serial}</text>
    <g transform="translate(77 107)" fill="none" stroke="currentColor" strokeWidth="3">
      <circle r="13"/><circle r="4"/><path d="M-13 0h9M4 0h9M0 4v9"/>
    </g>
    <text x="169" y="117" fontSize="30" letterSpacing="-1.6" fontWeight="900">DriveGuru</text>
    <rect x="93" y="142" width="134" height="124" fill="#f4f4f1"/>
    {photo ? <image href={photo} x="93" y="142" width="134" height="124" preserveAspectRatio="xMidYMid slice"/> :
      <g transform="translate(160 204)">
        {[45,51,57].map(r=><circle key={r} r={r} fill="none" stroke="currentColor" strokeOpacity=".23"/>)}
        <circle r="41" fill="var(--primary)"/>
        <text y="11" fontWeight="800" fontSize="32" fill="white">{initials(name)}</text>
      </g>}
    <text x="160" y="305" fontSize="22" fontWeight="800" textLength={name.length>16 ? 209 : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
    <text x="160" y="325" fontSize="13" fontWeight="600">{course}</text>
    <path d="M59 340h202" stroke="currentColor" opacity=".35"/>
    <text x="160" y="359" fontWeight="800" fontSize="15">{completed}{total ? " / "+total : ""} lessons completed</text>
    <text x="160" y="383" fontSize="11" letterSpacing="1.6" fontWeight="700">TAP TO FLIP ↻</text>
  </svg>;
}
