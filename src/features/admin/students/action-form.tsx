"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useModalClose } from "@/features/admin/ui/modal";
import { cn } from "@/lib/utils";
import type { FormAction, FormState } from "./form-state";

/** React form actions reset uncontrolled fields even for a returned validation error.
 * Submit in a transition and let the owner decide when to reset the form. */
export function useAdminForm(action: FormAction, onSaved?: (state: FormState) => void) {
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await action(state, data);
      setState(next);
      if (next.ok) onSaved?.(next);
    });
  }
  return { state, submit, pending, clear: () => setState({}) };
}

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
  allowReset = false,
  cancelHref,
  variant = "default",
  successView,
}: {
  action: FormAction;
  children: React.ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  allowReset?: boolean;
  cancelHref?: string;
  variant?: "default" | "outline" | "secondary";
  /** Replaces the form after a successful submit (e.g. to show a one-time password). */
  successView?: (state: FormState) => React.ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const closeModal = useModalClose();
  const { state, pending, submit, clear } = useAdminForm(action, () => {
    setDirty(false);
    if (resetOnSuccess) ref.current?.reset();
    closeModal?.();
  });

  if (state.ok && successView) return <>{successView(state)}</>;

  return (
    <form
      ref={ref}
      className={cn("flex flex-col gap-3", className)}
      onSubmit={submit}
      onChange={allowReset ? () => { setDirty(true); clear(); } : undefined}
      onReset={allowReset ? () => { clear(); setDirty(false); } : undefined}
    >
      {children}
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.message ? (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
          {state.message}{" "}
          {state.href ? (
            <Link href={state.href} className="underline underline-offset-4">
              {state.hrefLabel ?? "Open"}
            </Link>
          ) : null}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant={variant} disabled={pending}>
          {pending && <Spinner />}
          {pending ? pendingLabel : submitLabel}
        </Button>
        {dirty && <span role="status" className="work-warn">Unsaved changes</span>}
        {allowReset && <Button type="reset" disabled={pending} variant="ghost">Cancel</Button>}
        {cancelHref && <Link href={cancelHref} className="rounded-full px-4 py-2 text-sm hover:bg-muted">Cancel</Link>}
      </div>
    </form>
  );
}

/** Label + control stack used across the admin forms. */
export function FormField({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

export function CheckField({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}
