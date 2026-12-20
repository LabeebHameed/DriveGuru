"use client";

import { useState, type PointerEvent } from "react";
import { axes, keys, scores, type Axis, type Scores } from "./model";
import "./rating-input.css";

const stops = [1, 2, 3, 4, 5];

export function RatingInput({ draft, disabled, onChange, onExit, onFinish }: {
  draft: Partial<Scores>; disabled: boolean; onChange: (scores: Partial<Scores>) => void;
  onExit: () => void; onFinish: () => void;
}) {
  return <section className="segment-rating">
    <p className="mb-3 text-xs">Tap or slide to rate each skill from 1 to 5</p>
    {keys.map(skill => <SkillBar key={skill} skill={skill} score={draft[skill]} disabled={disabled}
      rate={value => onChange({ ...draft, [skill]: value })}/>)}
    <div className="mt-3 flex gap-2">
      <button type="button" className="rounded-full border border-black/20 px-5" disabled={disabled}
        onClick={onExit}>Cancel</button>
      <button type="button" className="min-h-12 flex-1 rounded-full bg-[#284e91] font-semibold text-white disabled:opacity-40"
        disabled={disabled || !scores.safeParse(draft).success} onClick={onFinish}>
        {disabled ? "Saving…" : "Submit"}
      </button>
    </div>
  </section>;
}

function SkillBar({ skill, score, disabled, rate }: {
  skill: Axis; score?: number; disabled: boolean; rate: (value: number) => void;
}) {
  const [position, setPosition] = useState<number | null>(null);

  function slide(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * stops.length;
    setPosition(x);
    const n = Math.min(5, Math.max(1, Math.floor(x) + 1));
    if (score !== n) rate(n);
  }

  return <div className="mb-1">
    <div className="flex items-center justify-between text-sm font-semibold">
      <span>{axes[skill]}</span>
      <span className="text-xs tabular-nums text-[#284e91]">{score ?? "–"} / 5</span>
    </div>
    <div className="score-bars" role="slider" tabIndex={disabled ? -1 : 0}
      aria-label={axes[skill]} aria-valuemin={1} aria-valuemax={5}
      aria-valuenow={score ?? 1} aria-valuetext={score ? score + " out of 5" : "Unrated"}
      aria-disabled={disabled}
      onPointerDown={event => {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        slide(event);
      }}
      onPointerMove={event => {
        if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) slide(event);
      }}
      onLostPointerCapture={() => setPosition(null)}
      onKeyDown={event => {
        if (disabled) return;
        const commands: Record<string, number> = {
          ArrowLeft: (score ?? 2) - 1, ArrowDown: (score ?? 2) - 1,
          ArrowRight: (score ?? 0) + 1, ArrowUp: (score ?? 0) + 1, Home: 1, End: 5,
        };
        const next = /^[1-5]$/.test(event.key) ? Number(event.key) : commands[event.key];
        if (typeof next === "number") {
          event.preventDefault();
          rate(Math.max(1, Math.min(5, next)));
        }
      }}>
      {stops.map(n => {
        const distance = position === null ? Infinity : position - (n - .5);
        const lift = 16 * Math.exp(-distance * distance * .8);
        return <span key={n} style={{ height: 24 + lift, backgroundColor: n <= (score ?? 0) ? "#284e91" : "#dedbd3" }}/>;
      })}
    </div>
  </div>;
}
