"use client";

import { motion } from "motion/react";
import { useActionState, useState } from "react";
import { login, type LoginState } from "@/app/baap/actions";
import { Logo } from "./Logo";

const initialState: LoginState = { error: null, attempt: 0 };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initialState);
  const [visible, setVisible] = useState(false);

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-neutral-100/70 px-5">
      <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />
      <motion.form
        action={formAction}
        key={state.error ? state.attempt : "form"}
        initial={state.attempt === 0 ? { opacity: 0, y: 16 } : false}
        animate={state.error ? { x: [0, -10, 10, -6, 6, -3, 3, 0], opacity: 1, y: 0 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative w-full max-w-sm rounded-[2rem] border border-neutral-200 bg-white p-7 shadow-[0_40px_90px_-50px_rgba(0,0,0,0.45)]"
      >
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Welcome back, baap 😎</h1>
        <p className="mt-1 text-sm text-neutral-500">Enter the admin password to customise the experience.</p>

        <label htmlFor="password" className="mt-6 block text-sm font-medium text-neutral-800">
          Password
        </label>
        <div className="relative mt-1.5">
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            autoFocus
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50/60 px-3.5 py-3 pr-16 text-[15px] outline-none transition focus:border-neutral-950 focus:bg-white focus:ring-4 focus:ring-neutral-950/5"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-500 hover:bg-neutral-100"
          >
            {visible ? "Hide" : "Show"}
          </button>
        </div>
        {state.error && (
          <p role="alert" className="mt-2 text-sm font-medium text-red-600">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-neutral-950 text-[15px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending && <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
          {pending ? "Checking…" : "Enter"}
        </button>
      </motion.form>
    </main>
  );
}
