"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { id: string; kind: string; title: string; body: string; href: string | null; readAt: string | null; createdAt: string };

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * The in-app inbox for every role: a round bell with an unread count that opens a sheet of the
 * latest notifications (from GET /api/notifications). Polls every 30 s while the tab is visible.
 * Pass `className` to size the button for its header (e.g. a 30 px phone header or the admin bar).
 */
export function NotificationInbox({ className }: { className?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    if (document.hidden) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { unread: number; notifications: Item[] };
      setItems(data.notifications);
      setUnread(data.unread);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // Initial fetch, then a light poll; the inbox is a client-only widget.
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 30_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [load]);

  async function markRead(id: string) {
    setItems((list) => list.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)));
    setUnread((n) => Math.max(0, n - (items.some((x) => x.id === id && !x.readAt) ? 1 : 0)));
    await fetch(`/api/notifications/${id}/read`, { method: "POST" }).catch(() => {});
  }

  async function markAll() {
    setItems((list) => list.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    setUnread(0);
    await fetch("/api/notifications/read-all", { method: "POST" }).catch(() => {});
  }

  return (
    <>
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => {
          void load();
          dialog.current?.showModal();
        }}
        className={cn("relative grid size-[30px] place-items-center rounded-full border bg-card text-foreground", className)}
      >
        <Bell size={15} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="inbox-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-0 mt-auto max-h-[85svh] w-full max-w-none rounded-t-[28px] bg-card p-0 text-foreground backdrop:bg-black/40 sm:m-auto sm:max-w-md sm:rounded-[28px]"
      >
        <div className="sticky top-0 flex items-center gap-2 border-b bg-card px-5 py-4">
          <h2 id="inbox-title" className="text-base font-semibold">Notifications</h2>
          {unread > 0 && (
            <button type="button" onClick={markAll} className="ml-auto h-7 rounded-full border px-3 text-xs font-medium">
              Mark all read
            </button>
          )}
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className={cn("grid size-8 place-items-center rounded-full bg-muted", unread === 0 && "ml-auto")}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {failed && <p role="alert" className="px-5 pt-3 text-sm text-bad">Could not load notifications. Retrying…</p>}
        {!items.length ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          <ul className="divide-y pb-[env(safe-area-inset-bottom)]">
            {items.map((n) => {
              const content = (
                <>
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-primary")} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", n.readAt ? "font-medium" : "font-semibold")}>{n.title}</span>
                    <span className="mt-0.5 block text-[13px] text-muted-foreground">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">{when.format(new Date(n.createdAt))}</span>
                  </span>
                </>
              );
              const row = "flex w-full gap-3 px-5 py-3 text-left hover:bg-muted/60";
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} className={row} onClick={() => { void markRead(n.id); dialog.current?.close(); }}>{content}</Link>
                  ) : (
                    <button type="button" className={row} onClick={() => markRead(n.id)}>{content}</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </dialog>
    </>
  );
}
