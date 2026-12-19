"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useModalClose } from "@/features/admin/ui/modal";
import { cn } from "@/lib/utils";
import type { FormAction, FormState } from "./form-state";

/**
 * A form that runs an admin server action and shows its error / message below the fields.
 * It submits through a transition (not the form `action` prop) so a failed submit keeps what was typed.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  className,
  resetOnSuccess = false,
  variant = "default",
  successView,
}: {
  action: FormAction;
  children: React.ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  variant?: "default" | "outline" | "secondary";
  /** Replaces the form after a successful submit (e.g. to show a one-time password). */
  successView?: (state: FormState) => React.ReactNode;
}) {
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const closeModal = useModalClose();

  if (state.ok && successView) return <>{successView(state)}</>;

  return (
    <form
      ref={ref}
      className={cn("flex flex-col gap-3", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const next = await action(state, fd);
          setState(next);
          if (next.ok && resetOnSuccess) ref.current?.reset();
          // Inside a popup, a saved form dismisses it; the page behind refreshes with the new data.
          if (next.ok) closeModal?.();
        });
      }}
    >
      {children}
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.message ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">
          {state.message}{" "}
          {state.href ? (
            <Link href={state.href} className="underline underline-offset-4">
              {state.hrefLabel ?? "Open"}
            </Link>
          ) : null}
        </p>
      ) : null}
      <div>
        <Button type="submit" variant={variant} disabled={pending}>
          {pending && <Spinner />}
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Label + control stack used across the admin forms. */
export function FormField({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-2">
        {label}
      </label>
      {children}
    </div>
  );
}

export function CheckField({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-10 items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}
