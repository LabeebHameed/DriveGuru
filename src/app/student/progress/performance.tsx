"use client";

import { Eye, X } from "lucide-react";
import { useId, useRef } from "react";

const levels = [
  "Needs guidance",
  "Needs practice",
  "Developing",
  "Confident",
  "Independent",
] as const;

type Rating = { skill: string; score: 1 | 2 | 3 | 4 | 5 };

const car: Rating[] = [
  { skill: "Steering", score: 5 },
  { skill: "Braking", score: 4 },
  { skill: "Clutch control", score: 3 },
  { skill: "Reverse parking", score: 2 },
  { skill: "Hill starts", score: 2 },
];

const scooter: Rating[] = [
  { skill: "Balance", score: 4 },
  { skill: "Throttle control", score: 3 },
  { skill: "Braking", score: 4 },
  { skill: "Tight turns", score: 2 },
];

type Props = {
  vehicleType: "car" | "two_wheeler";
  completed: number;
  ratings?: Rating[];
  lesson?: { number: number; time: string; instructor: string; minutes: number };
};

export function Performance({ vehicleType, completed, ratings, lesson }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const demo = process.env.NODE_ENV === "development" && completed > 0 && !ratings;
  const titleId = useId();
  const label = lesson ? `View performance for lesson ${lesson.number}, ${lesson.time}` : "View driving performance";
  const examples = vehicleType === "car" ? car : scooter;
  const offset = (lesson?.number ?? 1) - 1;
  const skills = ratings ?? (demo ? examples.filter((_, index) =>
    !lesson || index === offset % examples.length || index === (offset + 1) % examples.length
  ) : []);

  return <>
    <button type="button" title={label} aria-label={label}
      aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
      className="inline-flex h-10 items-center justify-center gap-1.5 px-3 text-sm font-medium rounded-full bg-accent-tint text-primary hover:bg-primary hover:text-primary-foreground">
      <Eye size={18} aria-hidden="true" /> View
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
      {demo && <p className="mt-3 rounded-xl bg-warn-tint px-3 py-2 text-sm text-warn">
        Sample ratings for this demo. Your instructor hasn’t recorded scores yet.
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
