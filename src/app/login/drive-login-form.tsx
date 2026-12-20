"use client";

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const VisibilityIcon = visible ? EyeOff : Eye;

  return (
    <form action={action} className="login-form" aria-busy={pending}>
      <div>
        <Label htmlFor="email">Email address</Label>
        <div className="login-field">
          <Mail aria-hidden="true" />
          <Input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="off"
          />
        </div>
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <div className="login-field">
          <LockKeyhole aria-hidden="true" />
          <Input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            placeholder="Enter your password"
            required
            autoComplete="current-password"
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "login-error" : undefined}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="login-toggle"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible(!visible)}
          >
            <VisibilityIcon aria-hidden="true" />
          </Button>
        </div>
        {state.error && (
          <p id="login-error" role="alert" className="mt-2 text-sm text-destructive">
            {state.error}
          </p>
        )}
      </div>
      <Button type="submit" className="login-submit" disabled={pending} size="lg">
        {pending ? <><Spinner /> Signing in…</> : <>Sign in <ArrowRight aria-hidden="true" /></>}
      </Button>
    </form>
  );
}
