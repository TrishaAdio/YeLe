"use client";

import { useId, useState, type ReactNode } from "react";
import { COUNTDOWN_MAX_SECONDS, COUNTDOWN_MIN_SECONDS, MAX_WAITING_MESSAGES } from "@/lib/config";

export function Section({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-7">
      <header className="mb-6 flex items-start gap-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-neutral-950 text-white">{icon}</span>
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-neutral-500">{description}</p>}
        </div>
      </header>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

const fieldBase =
  "rounded-xl border border-neutral-200 bg-neutral-50/60 px-3.5 py-2.5 text-[15px] text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:ring-4 focus:ring-neutral-950/5";
const inputClass = `w-full ${fieldBase}`;

export function TextField({
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  hint,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  hint?: string;
  required?: boolean;
}) {
  const id = useId();
  const empty = required && value.trim().length === 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-neutral-800">
          {label}
          {required && <span className="text-neutral-400"> *</span>}
        </label>
        <span className="font-mono text-[11px] text-neutral-400">
          {value.length}/{maxLength}
        </span>
      </div>
      <input
        id={id}
        className={`${inputClass} ${empty ? "border-red-300" : ""}`}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      {empty ? (
        <p className="text-xs text-red-600">This one can&apos;t be empty.</p>
      ) : (
        hint && <p className="text-xs text-neutral-500">{hint}</p>
      )}
    </div>
  );
}

/** One message per line. Keeps its own text so typing new lines works. */
export function MessagesField({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const id = useId();
  const [raw, setRaw] = useState(() => value.join("\n"));
  const count = value.length;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-neutral-800">
          Rotating messages
        </label>
        <span className="font-mono text-[11px] text-neutral-400">
          {count}/{MAX_WAITING_MESSAGES}
        </span>
      </div>
      <textarea
        id={id}
        rows={6}
        className={`${inputClass} resize-y leading-relaxed`}
        value={raw}
        placeholder={"Good things take time ✨\nGrab some water 💧"}
        onChange={(event) => {
          const next = event.target.value;
          setRaw(next);
          onChange(
            next
              .split("\n")
              .map((line) => line.trim().slice(0, 140))
              .filter(Boolean)
              .slice(0, MAX_WAITING_MESSAGES),
          );
        }}
      />
      <p className="text-xs text-neutral-500">One per line. They change every 6 seconds under the timer.</p>
    </div>
  );
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-neutral-200 px-4 py-3 transition hover:border-neutral-300">
      <span>
        <span className="block text-sm font-medium text-neutral-900">{label}</span>
        {description && <span className="block text-xs text-neutral-500">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="h-7 w-12 rounded-full bg-neutral-200 transition peer-checked:bg-neutral-950 peer-focus-visible:ring-4 peer-focus-visible:ring-neutral-950/15" />
        <span className="absolute left-1 top-1 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium text-neutral-800">{label}</legend>
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-neutral-100 p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={`rounded-xl px-3 py-2 text-left transition ${
              value === option.value ? "bg-white text-neutral-950 shadow-sm" : "text-neutral-500 hover:text-neutral-800"
            }`}
          >
            <span className="block text-sm font-semibold">{option.label}</span>
            {option.hint && <span className="block text-xs text-neutral-500">{option.hint}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const PRESETS = [60, 180, 300, 600];

function parseDigits(text: string): number {
  const value = Number.parseInt(text.replace(/\D/g, ""), 10);
  return Number.isFinite(value) ? value : 0;
}

function NumberBox({ label, value, onChange }: { label: "min" | "sec"; value: number; onChange: (v: number) => void }) {
  return (
    <label className="relative shrink-0">
      <input
        inputMode="numeric"
        className={`${fieldBase} w-[6.5rem] pr-10 text-center font-mono text-xl font-semibold tabular-nums`}
        value={String(value).padStart(2, "0")}
        onChange={(event) => onChange(parseDigits(event.target.value))}
        onFocus={(event) => event.target.select()}
        aria-label={label === "min" ? "Minutes" : "Seconds"}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">{label}</span>
    </label>
  );
}

export function DurationField({ seconds, onChange }: { seconds: number; onChange: (value: number) => void }) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const set = (m: number, s: number) =>
    onChange(Math.min(COUNTDOWN_MAX_SECONDS, Math.max(COUNTDOWN_MIN_SECONDS, m * 60 + s)));

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-medium text-neutral-800">Countdown length</span>
      <div className="flex flex-wrap items-center gap-2">
        <NumberBox label="min" value={minutes} onChange={(v) => set(Math.min(60, v), rest)} />
        <span className="pb-1 text-2xl font-semibold text-neutral-300">:</span>
        <NumberBox label="sec" value={rest} onChange={(v) => set(minutes, Math.min(59, v))} />
        <span className="ml-1 text-sm text-neutral-500">5 seconds to 60 minutes</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onChange(preset)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              seconds === preset
                ? "border-neutral-950 bg-neutral-950 text-white"
                : "border-neutral-200 text-neutral-700 hover:border-neutral-400"
            }`}
          >
            {preset / 60} min
          </button>
        ))}
      </div>
    </div>
  );
}
