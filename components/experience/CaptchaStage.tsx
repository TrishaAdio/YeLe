"use client";

import { AnimatePresence, motion } from "motion/react";
import type { SiteConfig } from "@/lib/config";
import type { CaptchaAudioState } from "./hooks";
import { useFx } from "./performance";

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export type Challenge = { id: number; answer: number; options: number[] };
export type Feedback = { kind: "wrong" | "correct"; pick: number; challengeId: number } | null;

type Props = {
  config: SiteConfig;
  challenge: Challenge;
  audioState: CaptchaAudioState;
  canAnswer: boolean;
  feedback: Feedback;
  onPlay: () => void;
  onNewNumber: () => void;
  onPick: (n: number) => void;
};

export function CaptchaStage({ config, challenge, audioState, canAnswer, feedback, onPlay, onNewNumber, onPick }: Props) {
  const fx = useFx();
  const wrongNow = feedback?.kind === "wrong" && feedback.challengeId === challenge.id;
  const locked = !canAnswer || wrongNow || feedback?.kind === "correct";

  const status =
    audioState === "playing"
      ? "Listening…"
      : audioState === "loading"
        ? "Loading sound…"
        : audioState === "error"
          ? "Couldn't play the sound. Check your volume and tap replay."
          : canAnswer
            ? "Tap replay to hear it again"
            : "Tap play to hear the number";

  return (
    <motion.section
      className="safe-pad relative flex min-h-full w-full items-center justify-center overflow-hidden"
      initial={fx === "high" ? { opacity: 0, y: 24, filter: "blur(10px)" } : { opacity: 0, y: fx === "low" ? 0 : 18 }}
      animate={fx === "high" ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: fx === "low" ? 1 : 1.03 }}
      transition={{ duration: 0.55, ease: EASE_OUT }}
    >
      {fx !== "low" && <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />}

      <motion.div
        className="relative z-10 w-full max-w-md rounded-[2rem] border border-neutral-200 bg-white p-6 shadow-[0_40px_90px_-50px_rgba(0,0,0,0.45)] sm:p-8"
        animate={wrongNow && fx !== "low" ? { x: [0, -12, 12, -8, 8, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-600">
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
              <path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6l-7-3Z" strokeLinejoin="round" />
              <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Audio captcha
          </span>
          <span className="font-mono text-xs text-neutral-400">1–10</span>
        </div>

        <h1 className="mt-5 text-balance text-[clamp(1.4rem,5.4vw,1.75rem)] font-semibold leading-tight tracking-tight">
          {config.captchaTitle}
        </h1>
        {config.captchaSubtitle && <p className="mt-1.5 text-balance text-neutral-500">{config.captchaSubtitle}</p>}

        <div className="mt-9 flex flex-col items-center">
          <PlayButton state={audioState} onClick={onPlay} />
          <p className="mt-3 min-h-5 text-center text-sm text-neutral-500" aria-live="polite">
            {status}
          </p>
        </div>

        <div className="mt-7 grid grid-cols-3 gap-3" role="group" aria-label="Choose the number you heard">
          {challenge.options.map((n, i) => {
            const isWrongPick = wrongNow && feedback?.pick === n;
            const isCorrectPick = feedback?.kind === "correct" && feedback.pick === n;
            return (
              <motion.button
                key={`${challenge.id}-${n}`}
                type="button"
                disabled={locked}
                onClick={() => onPick(n)}
                initial={{ opacity: 0, y: fx === "low" ? 0 : 16, scale: fx === "low" ? 1 : 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.1 + i * 0.07, type: "spring", stiffness: 380, damping: 26 }}
                whileTap={locked ? undefined : { scale: 0.94 }}
                className={[
                  "relative flex aspect-square items-center justify-center rounded-2xl border-2 text-[clamp(2rem,9vw,2.75rem)] font-semibold tabular-nums transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/20",
                  isWrongPick
                    ? "border-red-500 bg-red-500 text-white"
                    : isCorrectPick
                      ? "border-neutral-950 bg-neutral-950 text-white"
                      : "border-neutral-950 bg-white text-neutral-950 hover:bg-neutral-950 hover:text-white disabled:hover:bg-white disabled:hover:text-neutral-950",
                  locked && !isWrongPick && !isCorrectPick ? "opacity-35" : "",
                ].join(" ")}
                aria-label={`Number ${n}`}
              >
                {n}
                {isCorrectPick && (
                  <motion.span
                    className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full bg-emerald-500 text-white shadow"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 20 }}
                    aria-hidden
                  >
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={3}>
                      <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </div>

        <div className="min-h-6 pt-4" aria-live="assertive">
          <AnimatePresence>
            {feedback?.kind === "wrong" && config.captchaWrong && (
              <motion.p
                key={feedback.challengeId}
                className="text-center text-sm font-medium text-red-600"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                {config.captchaWrong}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-3 flex items-center justify-center gap-2 text-sm font-medium">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" strokeLinejoin="round" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
            </svg>
            Replay
          </button>
          <span className="h-4 w-px bg-neutral-200" aria-hidden />
          <button
            type="button"
            onClick={onNewNumber}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Retry
          </button>
        </div>
      </motion.div>
    </motion.section>
  );
}

function PlayButton({ state, onClick }: { state: CaptchaAudioState; onClick: () => void }) {
  const fx = useFx();
  const playing = state === "playing";
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.93 }}
      aria-label={playing ? "Playing the number" : "Play the number"}
      className="relative grid size-28 place-items-center rounded-full bg-neutral-950 text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)] outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/20"
    >
      {playing &&
        fx !== "low" &&
        [0, 1].map((i) => (
          <motion.span
            key={i}
            aria-hidden
            className="absolute inset-0 rounded-full border-2 border-neutral-950"
            initial={{ scale: 1, opacity: 0.5 }}
            animate={{ scale: 1.45, opacity: 0 }}
            transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.7, ease: "easeOut" }}
          />
        ))}
      {playing ? (
        <span className="flex h-10 items-center gap-1.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="eq-bar h-full w-1.5 rounded-full bg-white"
              style={{ animationDelay: `${i * 0.14}s`, animationDuration: `${0.8 + (i % 2) * 0.25}s` }}
            />
          ))}
        </span>
      ) : state === "loading" ? (
        <span className="size-9 animate-spin rounded-full border-[3px] border-white/25 border-t-white" aria-hidden />
      ) : (
        <svg viewBox="0 0 24 24" className="ml-1 size-11" fill="currentColor" aria-hidden>
          <path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.4-6.5a1 1 0 0 0 0-1.7L9.5 4.6A1 1 0 0 0 8 5.5Z" />
        </svg>
      )}
    </motion.button>
  );
}
