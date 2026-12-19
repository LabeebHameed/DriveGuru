"use client";

import { X } from "lucide-react";
import { useId, useRef } from "react";
import { cn } from "@/lib/utils";

const levels = [
  "Needs guidance",
  "Needs practice",
  "Developing",
  "Confident",
  "Independent",
] as const;

type Rating = { skill: string; score: 1 | 2 | 3 | 4 | 5 };

type Props = {
  completed: number;
  ratings?: Rating[];
  lesson?: { number: number; time: string; instructor: string; minutes: number };
  /** "solid" is the dark pill used for the whole course; the default is the light pill used per lesson. */
  tone?: "solid" | "soft";
};

export function Performance({ completed, ratings, lesson, tone = "soft" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const label = lesson ? `View performance for lesson ${lesson.number}, ${lesson.time}` : "View driving performance";
  const skills = ratings ?? [];

  return <>
    <button type="button" title={label} aria-label={label}
      aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
      className={cn("inline-flex h-8 items-center justify-center rounded-full px-3 text-xs font-medium",
        tone === "solid" ? "bg-foreground text-background hover:bg-foreground/85" : "bg-muted text-foreground hover:bg-accent-tint hover:text-primary")}>
      Performance
    </button>
    <dialog ref={dialog} aria-labelledby={titleId}
      className="m-auto max-h-[90svh] w-[min(92vw,28rem)] rounded-3xl bg-card p-5 text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="text-xl font-semibold">
          {lesson ? `Lesson ${lesson.number} performance` : "Driving performance"}
        </h2>
        <form method="dialog">
          <button aria-label="Close performance" className="grid size-10 place-items-center rounded-full bg-muted">
            <X size={18} aria-hidden="true" />
          </button>
        </form>
      </div>
      {lesson && <p className="mt-1 text-sm text-muted-foreground">
        {lesson.time} IST · {lesson.minutes} min · {lesson.instructor}
      </p>}
      {skills.length ? <>
        <p className="mt-4 text-sm text-muted-foreground">1 = Needs guidance · 5 = Independent</p>
        <ul className="mt-4 grid gap-5">
          {skills.map(({ skill, score }) => (
            <li key={skill}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{skill}</span>
                <span className="text-sm tabular-nums">{score}/5</span>
              </div>
              <div className="my-1.5 flex gap-1" aria-hidden="true">
                {levels.map((level, index) => (
                  <span key={level} className={`h-2 flex-1 rounded-full ${index < score ? "bg-primary" : "bg-muted"}`} />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{levels[score - 1]}</p>
            </li>
          ))}
        </ul>
      </> : <p className="mt-4 text-sm text-muted-foreground">
        {completed ? "Your instructor hasn’t recorded any skill ratings yet." : "Skill ratings will appear after your first assessed lesson."}
      </p>}
    </dialog>
  </>;
}
