"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createPaper, passMark, seconds, total, advance, duration, type Attempt } from "@/features/student/practice";
import { RoadSign } from "./road-sign";

export function Practice() {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [now, setNow] = useState(0);
  const { paper = [], answers = [], deadline = 0 } = attempt ?? {};
  const index = answers.length;
  const question = paper[index];
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  const score = paper.filter((q, i) => answers[i] === q.correct).length;

  function start() {
    const time = Date.now();
    setNow(time);
    setAttempt({ paper: createPaper(), answers: [], deadline: time + duration });
  }

  useEffect(() => {
    if (!question) return;
    function tick() {
      const time = Date.now();
      setNow(time);
      setAttempt(current => current && advance(current, time));
    }
    const timer = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [question]);

  return <section aria-label="Learner’s practice" className="rounded-2xl border border-primary/20 bg-card p-5 shadow-sm">
    <div className="flex items-center gap-2">
      <ClipboardCheck size={20} className="text-primary" />
      <h2 className="text-lg font-semibold">RTO learner’s mock test</h2>
    </div>
    {!attempt ? <>
      <p className="mt-2 text-sm text-muted-foreground">Maharashtra · English · Practice only</p>
      <dl className="my-4 grid grid-cols-3 divide-x rounded-xl bg-accent-tint py-3 text-center text-primary">
        {[["Questions", total], ["Time each", seconds + "s"], ["To pass", passMark + "/" + total]].map(([label, value]) =>
          <div key={label} className="flex flex-col-reverse"><dt className="text-xs">{label}</dt><dd className="text-xl font-semibold">{value}</dd></div>)}
      </dl>
      <p className="text-sm">Answer random questions on Indian road signs and traffic rules. Tap an option to lock it in and move on. Unanswered questions time out and score zero.</p>
      <Button className="mt-4" size="lg" onClick={start}>Start mock test</Button>
    </> : question ? <>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span>Question {index + 1} of {total}</span>
        <span role="timer" className={`flex items-center gap-1 font-semibold tabular-nums ${remaining <= 5 ? "text-destructive" : "text-primary"}`}><Timer size={16} />{remaining}s</span>
      </div>
      <progress className="my-2 h-1.5 w-full accent-primary" aria-label="Time left" value={remaining} max={seconds} />
      <div aria-live="polite" aria-atomic="true">
        {answers.at(-1) === null && <p className="text-sm text-destructive">Time ran out on the previous question.</p>}
        <h3 className="mb-3 font-medium">{index + 1}. {question.prompt}</h3>
        {question.sign && <RoadSign sign={question.sign} />}
      </div>
      <div key={index} className="grid gap-2">
        {question.choices.map((choice, i) => (
          <button key={choice} type="button" className="flex items-center gap-3 rounded-xl border p-3 text-left text-sm hover:border-primary focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => {
              const time = Date.now();
              setNow(time);
              setAttempt(current => current === attempt ? advance(attempt, time, i) : current);
            }}>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-tint font-semibold text-primary">{"ABC"[i]}</span>
            {choice}
          </button>
        ))}
      </div>
      <Button className="mt-3" variant="outline" onClick={() => setAttempt(null)}>Exit mock test</Button>
    </> : <>
      <h3 role="status" className="my-3 text-xl font-semibold">{score >= passMark ? "Passed" : "Not passed"} · {score}/{total}</h3>
      <p className="mb-3 text-sm">{passMark} correct required · {answers.filter(a => a === null).length} timed out</p>
      <div className="flex gap-2">
        <Button onClick={start}>Try again</Button>
        <Button variant="outline" onClick={() => setAttempt(null)}>Close review</Button>
      </div>
      <ol className="mt-4 divide-y text-sm">
        {paper.map((q, i) => {
          const answer = answers[i];
          return <li key={i} className="space-y-1 py-3">
            <p className="font-medium">{i + 1}. {q.prompt}</p>
            {q.sign && <RoadSign sign={q.sign} size={64} />}
            {answer !== q.correct && <p className="text-destructive">{answer == null ? "Timed out" : "Incorrect · You chose " + q.choices[answer]}</p>}
            <p className="font-medium text-primary">Correct answer · {q.choices[q.correct]}</p>
            <p className="text-muted-foreground">{q.explanation}</p>
          </li>;
        })}
      </ol>
      <a className="text-sm text-primary underline" href="https://transport.maharashtra.gov.in/Site/Upload/Pdf/Question-Bank-English.pdf" target="_blank" rel="noreferrer">Maharashtra learner’s licence question bank (PDF)</a>
    </>}
  </section>;
}
