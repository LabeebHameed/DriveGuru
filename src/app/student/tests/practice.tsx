"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { createPaper, passMark, seconds, total, advance, duration, type Attempt } from "@/features/student/practice";
import { appendResult, HISTORY_KEY, parseHistory, practiceStats, toResult } from "@/features/student/practice-history";
import { cn } from "@/lib/utils";
import { RoadSign } from "./road-sign";

const HISTORY_EVENT = "dg-practice-history";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(HISTORY_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(HISTORY_EVENT, onChange);
  };
}

function readHistory() {
  try {
    return localStorage.getItem(HISTORY_KEY);
  } catch {
    return null;
  }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const card = "panel grid gap-4 p-5";

type Saved = { score: number; total: number };
const scheduledDay = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** `guardian`: a parent is viewing, so attempts are not recorded for the learner. */
export function Practice({ guardian = false }: { guardian?: boolean }) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [now, setNow] = useState(0);
  const saved = useRef<Attempt | null>(null);
  const stored = useSyncExternalStore(subscribe, readHistory, () => null);
  const history = useMemo(() => parseHistory(stored), [stored]);
  // The school's record (null until loaded, or when offline, then this device's copy is shown).
  const [server, setServer] = useState<Saved[] | null>(null);
  const [scheduled, setScheduled] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const stats = useMemo(() => practiceStats(server, history), [server, history]);
  const { paper = [], answers = [], deadline = 0 } = attempt ?? {};
  const index = answers.length;
  const question = paper[index];
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  const score = paper.filter((q, i) => answers[i] === q.correct).length;
  const finished = !!attempt && !question;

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/practice-tests", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json() as { tests: Saved[]; scheduled: { scheduledFor: string }[]; readyForTest: boolean };
        if (cancelled) return;
        setServer(data.tests);
        setScheduled(data.scheduled[0]?.scheduledFor ?? null);
        setReady(data.readyForTest);
      } catch {
        // Offline: the stats below fall back to this device's copy.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Save each finished attempt to the school (so staff see who is ready for the real test) and keep a copy
  // on this device: it is the offline fallback and the only place the signs / rules split lives.
  useEffect(() => {
    if (!finished || !attempt || saved.current === attempt || guardian) return;
    saved.current = attempt;
    const result = toResult(attempt.paper, attempt.answers, Date.now());
    try {
      localStorage.setItem(HISTORY_KEY, appendResult(localStorage.getItem(HISTORY_KEY), result));
      window.dispatchEvent(new Event(HISTORY_EVENT));
    } catch {
      // Private browsing can refuse storage; the practice itself still works.
    }
    (async () => {
      try {
        const res = await fetch("/api/practice-tests", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ score: result.score, total: result.total }),
        });
        if (!res.ok) return;
        const data = await res.json() as { test: Saved; readyForTest: boolean };
        setServer(list => list && [...list, data.test]);
        setScheduled(null);
        setReady(data.readyForTest);
      } catch {
        // Offline: the attempt stays on this device.
      }
    })();
  }, [finished, attempt, guardian]);

  const quit = <button type="button" onClick={() => setAttempt(null)}
    className="flex h-10 w-fit items-center gap-1 rounded-full border bg-card pr-3 pl-2 text-xs">
    <ChevronLeft size={14} aria-hidden="true" /> {finished ? "Close review" : "Quit practice"}
  </button>;

  if (!attempt) return <section aria-label="Road sign practice" className={card}>
    <div className="flex h-[120px] items-center justify-center gap-3.5 rounded-xl bg-muted">
      <RoadSign sign="yield" size={52} />
      <RoadSign sign="speed" size={56} />
      <RoadSign sign="right" size={52} />
    </div>
    <div>
      <h2 className="text-base font-semibold tracking-tight">Road sign practice</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{total} questions · {seconds} seconds each · from the RTO learner’s test bank</p>
      <p className="mt-1 text-xs text-muted-foreground">Pass mark {passMark} of {total}. Choose one answer per question. Timed-out questions score zero.</p>
    </div>
    {scheduled && <p className="rounded-xl bg-warn-tint px-3 py-2 text-xs text-warn">
      The school scheduled a practice test for {scheduledDay.format(new Date(scheduled))}. Take it below.
    </p>}
    {ready && <p className="rounded-xl bg-accent-tint px-3 py-2 text-xs font-medium text-primary">
      You are ready for the real learner’s test.
    </p>}
    {guardian && <p className="text-xs text-muted-foreground">Parent view: practice attempts are not recorded.</p>}
    <dl className="grid grid-cols-3 gap-2">
      <div className="rounded-xl bg-muted p-2.5">
        <dt className="text-[10px] text-muted-foreground">Best score</dt>
        <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{stats.best ? `${stats.best.score} / ${stats.best.total}` : "—"}</dd>
      </div>
      <div className="rounded-xl bg-muted p-2.5">
        <dt className="text-[10px] text-muted-foreground">Attempts</dt>
        <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{stats.attempts || "—"}</dd>
      </div>
      <div className={cn("rounded-xl p-2.5 wrap-anywhere", stats.weakest ? "bg-warn-tint text-warn" : "bg-muted")}>
        <dt className="text-[10px]">Weakest</dt>
        <dd className="mt-[3px] text-[13px] font-semibold">{stats.weakest ?? "—"}</dd>
      </div>
    </dl>
    {history.length > 0 && <details className="text-sm">
      <summary className="cursor-pointer py-3 font-medium text-primary">Attempt history</summary>
      <ol className="max-h-48 divide-y overflow-auto">{history.slice().reverse().map((result, index) =>
        <li key={index} className="flex justify-between py-2">
          <span>{new Date(result.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
          <strong>{result.score} / {result.total}</strong>
        </li>)}</ol>
    </details>}
    <button type="button" onClick={start}
      className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground">
      Start practice <ArrowRight size={16} aria-hidden="true" />
    </button>
  </section>;

  if (question) return <>
    {quit}
    <section aria-label="Road sign practice" className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Question {index + 1} of {total}</h2>
        <div className="flex gap-1.5">
          <span role="timer" aria-label="Time left" className={cn("flex h-[22px] items-center rounded-full px-2.5 text-[11px] font-medium tabular-nums",
            remaining <= 5 ? "bg-bad-tint text-bad" : "bg-warn-tint text-warn")}>{clock(remaining)}</span>
        </div>
      </div>
      <progress className="h-1.5 w-full" aria-label="Questions answered" value={index} max={total}/>
      <div aria-live="polite" aria-atomic="true" className="grid gap-3">
        {answers.at(-1) === null && <p className="text-xs text-bad">Time ran out on the previous question.</p>}
        {question.sign && <div className="flex h-[130px] items-center justify-center rounded-xl bg-muted">
          <RoadSign sign={question.sign} size={96} />
        </div>}
        <h3 className="font-medium">{question.prompt}</h3>
      </div>
      <div key={index} className="grid gap-1.5">
        {question.choices.map((choice, i) => (
          <button key={choice} type="button"
            className="min-h-12 rounded-xl border border-transparent bg-muted px-3.5 py-2 text-left text-sm hover:border-primary focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => {
              const time = Date.now();
              setNow(time);
              setAttempt(current => current === attempt ? advance(attempt, time, i) : current);
            }}>
            {choice}
          </button>
        ))}
      </div>
    </section>
  </>;

  return <>
    {quit}
    <section aria-label="Practice result" className={card}>
      <h2 role="status" className="text-xl font-semibold tracking-tight">{score >= passMark ? "Passed" : "Not passed"} · {score}/{total}</h2>
      <p className="text-xs text-muted-foreground">{passMark} correct required · {answers.filter(a => a === null).length} timed out</p>
      <button type="button" onClick={start}
        className="flex h-11 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground">Try again</button>
      <ol className="divide-y text-[13px]">
        {paper.map((q, i) => {
          const answer = answers[i];
          return <li key={i} className="space-y-1 py-3">
            <p className="font-medium">{i + 1}. {q.prompt}</p>
            {q.sign && <RoadSign sign={q.sign} size={64} />}
            {answer !== q.correct && <p className="text-bad">{answer == null ? "Timed out" : "Incorrect · You chose " + q.choices[answer]}</p>}
            <p className="font-medium text-primary">Correct answer · {q.choices[q.correct]}</p>
            <p className="text-muted-foreground">{q.explanation}</p>
          </li>;
        })}
      </ol>
      <a className="inline-flex min-h-11 items-center text-sm text-primary underline" href="https://transport.maharashtra.gov.in/Site/Upload/Pdf/Question-Bank-English.pdf" target="_blank" rel="noreferrer">Maharashtra learner’s licence question bank (PDF)</a>
    </section>
  </>;
}
