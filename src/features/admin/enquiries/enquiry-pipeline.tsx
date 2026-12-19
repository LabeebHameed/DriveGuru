"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition, type PointerEvent } from "react";
import { ArrowRightLeft, CalendarClock, GripVertical } from "lucide-react";
import { formatYmd } from "@/lib/format";
import { moveEnquiry } from "./actions";
import { LEAD_STATUSES, STATUS_LABELS, followUpBucket, isOpen, type LeadStatus } from "./logic";

type Card = {
  id: string;
  name: string;
  interest: string;
  source: string;
  status: LeadStatus;
  linkedStudent: boolean;
  followUpOn: string | null;
};

type Drag = {
  card: Card;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  started: boolean;
};

type Preview = { card: Card; x: number; y: number; stage: LeadStatus | undefined };
type Feedback = { error: string } | { message: string; moved?: Card };

export function EnquiryPipeline({ cards, stageFilter, dueOnly, today }: {
  cards: Card[];
  stageFilter?: LeadStatus;
  dueOnly: boolean;
  today: string;
}) {
  const router = useRouter();
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const frame = useRef<number | undefined>(undefined);
  const saving = useRef(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, startTransition] = useTransition();
  const [displayed, applyMove] = useOptimistic(cards, (rows, move: { id: string; stage: LeadStatus }) =>
    rows.map(card => card.id === move.id ? { ...card, status: move.stage } : card)
  );

  function move(card: Card, destination: LeadStatus) {
    if (saving.current || pending || card.status === destination || card.linkedStudent) return;
    if (destination === "converted") {
      router.push(`/admin/students/enquiries/${card.id}/convert`);
      return;
    }
    saving.current = true;
    setFeedback({ message: `Saving ${card.name}…` });
    startTransition(async () => {
      applyMove({ id: card.id, stage: destination });
      try {
        const result = await moveEnquiry(card.id, card.status, destination);
        if ("error" in result) {
          setFeedback({ error: result.error });
        } else {
          setFeedback({ message: `${card.name} moved to ${STATUS_LABELS[destination]}.`, moved: { ...card, status: destination } });
        }
      } catch {
        setFeedback({ error: "The move couldn’t be confirmed. Refresh the board and check the enquiry before retrying." });
      } finally {
        saving.current = false;
      }
    });
  }

  function stageAt(x: number, y: number) {
    const lane = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-enquiry-stage]");
    if (!lane || !board.current?.contains(lane)) return undefined;
    return LEAD_STATUSES.find(stage => stage === lane.dataset.enquiryStage);
  }

  function draw(current: Drag) {
    setPreview({ card: current.card, x: current.x, y: current.y, stage: stageAt(current.x, current.y) });
  }

  function autoScroll() {
    const current = drag.current;
    const region = board.current;
    if (!current?.started || !region) return;
    const { left, right, top, bottom } = region.getBoundingClientRect();
    if (current.y >= top && current.y <= bottom) {
      const direction = current.x > right - 32 ? 1 : current.x < left + 32 ? -1 : 0;
      const before = region.scrollLeft;
      if (direction) region.scrollLeft += direction * 12;
      if (before !== region.scrollLeft) draw(current);
    }
    frame.current = requestAnimationFrame(autoScroll);
  }

  function stopDrag() {
    drag.current = null;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    setPreview(null);
  }

  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && drag.current) stopDrag();
    };
    window.addEventListener("keydown", cancelOnEscape);
    return () => {
      window.removeEventListener("keydown", cancelOnEscape);
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    };
  }, []);

  function startDrag(event: PointerEvent, card: Card) {
    if (event.button !== 0 || !event.isPrimary || saving.current || pending) return;
    drag.current = {
      card, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      x: event.clientX, y: event.clientY, started: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function trackDrag(event: PointerEvent) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    current.x = event.clientX;
    current.y = event.clientY;
    if (!current.started && Math.hypot(current.x - current.startX, current.y - current.startY) >= 5) {
      current.started = true;
      frame.current = requestAnimationFrame(autoScroll);
    }
    if (current.started) draw(current);
  }

  function finishDrag(event: PointerEvent) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const destination = current.started ? stageAt(event.clientX, event.clientY) : undefined;
    stopDrag();
    if (destination) move(current.card, destination);
  }

  const matchesView = (card: Card) =>
    (!stageFilter || stageFilter === card.status) && (!dueOnly || followUpBucket(card, today) !== null);
  const visible = displayed.filter(matchesView);
  const error = feedback && "error" in feedback ? feedback.error : null;
  const message = feedback && "message" in feedback
    ? feedback.message + (feedback.moved && !matchesView(feedback.moved) ? " Hidden by the current filters." : "")
    : null;

  return (
    <div className="min-w-0">
      <div className="enquiry-pipeline-toolbar">
        <p>Drag a lead or use Move to change its status.</p>
        <p role={error ? "alert" : "status"} className={error ? "text-destructive" : undefined}>
          {error ?? message}
        </p>
      </div>
      <div ref={board} className="enquiry-board" data-dragging={preview ? "true" : undefined} role="region" aria-busy={pending} aria-label="Enquiry pipeline by status" tabIndex={0}>
        {LEAD_STATUSES.map(stage => {
          const lane = visible.filter(card => card.status === stage);
          const isTarget = preview?.stage === stage && preview.card.status !== stage;
          return (
            <section key={stage} data-stage={stage} data-enquiry-stage={stage} data-target={isTarget ? "true" : undefined}
              className="enquiry-lane" aria-labelledby={`enquiry-stage-${stage}`}>
              <header className="enquiry-lane-header">
                <h2 id={`enquiry-stage-${stage}`}><span aria-hidden className="enquiry-stage-dot" data-stage={stage}/>{STATUS_LABELS[stage]}</h2>
                <span className="enquiry-stage-count">{lane.length}</span>
              </header>
              {lane.length ? (
                <ul className="flex flex-col gap-2">
                  {lane.map(card => {
                    const followUp = followUpBucket(card, today);
                    return (
                      <li key={card.id} className="enquiry-card" data-drag-source={preview?.card.id === card.id ? "true" : undefined}>
                        <div className="enquiry-card-heading">
                          {!card.linkedStudent && (
                            <span aria-hidden className="enquiry-grip" data-drag-handle={card.id}
                              onPointerDown={event => startDrag(event, card)}
                              onPointerMove={trackDrag} onPointerUp={finishDrag}
                              onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}>
                              <GripVertical size={16}/>
                            </span>
                          )}
                          <Link className="enquiry-card-link" href={`/admin/students/enquiries/${card.id}`}>{card.name}</Link>
                          {!card.linkedStudent && (
                            <label className="enquiry-move" title="Move enquiry">
                              <ArrowRightLeft size={14} aria-hidden/>
                              <select aria-label={`Move ${card.name}`} value="" disabled={pending}
                                onChange={event => {
                                  const stage = LEAD_STATUSES.find(status => status === event.target.value);
                                  if (stage) move(card, stage);
                                }}>
                                <option value="">Move to…</option>
                                {LEAD_STATUSES.filter(stage => stage !== card.status).map(stage => (
                                  <option key={stage} value={stage}>{stage === "converted" ? "Convert to student…" : STATUS_LABELS[stage]}</option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                        <p className="enquiry-card-interest">{card.interest}</p>
                        <div className="enquiry-card-footer">
                          <span>{card.source}</span>
                          {card.followUpOn && isOpen(stage) && (
                            <span className={followUp === "overdue" ? "enquiry-overdue" : "inline-flex items-center gap-1"}>
                              <CalendarClock aria-hidden size={13}/>
                              {followUp === "overdue" ? "Overdue" : followUp === "today" ? "Due today" : formatYmd(card.followUpOn)}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="enquiry-lane-empty">{stageFilter && stageFilter !== stage ? "Hidden by status filter" : "No matching enquiries"}</p>}
            </section>
          );
        })}
      </div>
      {preview && (
        <div className="enquiry-drag-preview" aria-hidden="true" style={{ left: preview.x + 12, top: preview.y + 12 }}>
          <strong>{preview.card.name}</strong>
          <span>{preview.stage === "converted" ? "Open enrolment form" : preview.stage ? STATUS_LABELS[preview.stage] : preview.card.interest}</span>
        </div>
      )}
    </div>
  );
}
