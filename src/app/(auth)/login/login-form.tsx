"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { loginAction } from "../actions";

export function LoginForm({ notice, next }: { notice?: string; next: string }) {
  const [state, action] = useActionState(loginAction, {} as FormState);

  return (
    <form action={action} className="space-y-5 animate-rise" noValidate>
      {state.lockedUntil ? (
        <Lockout key={state.lockedUntil} until={state.lockedUntil} />
      ) : state.error ? (
        <Notice tone="error">{state.error}</Notice>
      ) : (
        notice && <Notice>{notice}</Notice>
      )}

      <input type="hidden" name="next" value={next} />

      <Field
        name="email"
        label="Email address"
        type="email"
        autoComplete="email"
        inputMode="email"
        defaultValue={state.values?.email}
        required
      />

      <Field
        name="password"
        label="Password"
        aside={
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-mute underline-offset-4 hover:text-ink hover:underline"
          >
            Forgot password?
          </Link>
        }
      >
        {(control) => <PasswordInput name="password" autoComplete="current-password" required {...control} />}
      </Field>

      <SubmitButton className="w-full" pendingLabel="Checking">
        Sign in
      </SubmitButton>

      <p className="text-center text-sm text-mute">
        New to SOLACE?{" "}
        <Link
          href="/register"
          className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

function Lockout({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 1000)));
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [until]);

  if (left === 0) return <Notice>You can try signing in again now.</Notice>;

  const clock = left === null ? "15:00" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <Notice tone="error">
      <p className="font-semibold">Too many attempts.</p>
      <p className="mt-1">
        Sign-in for this address is paused for <span className="font-mono tabular-nums">{clock}</span>. You can still{" "}
        <Link href="/forgot-password" className="font-semibold underline underline-offset-2">
          reset your password
        </Link>
        .
      </p>
    </Notice>
  );
}
