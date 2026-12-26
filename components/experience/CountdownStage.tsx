"use client";

import { AnimatePresence, motion, useAnimate, useMotionValue, useTransform } from "motion/react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { formatClock, type SiteConfig } from "@/lib/config";
import { RollingClock } from "./RollingClock";
import { useFx } from "./performance";

type Props = {
  totalSeconds: number;
  config: SiteConfig;
  onComplete: () => void;
};

type Milestone = { id: string; at: number; text: string };
type Ripple = { id: number; x: number; y: number };

const RADIUS = 92;
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function CountdownStage({ totalSeconds, config, onComplete }: Props) {
  const fx = useFx();
  const totalMs = totalSeconds * 1000;

  // 0 → 1 as time passes. Drives the ring without re-rendering React.
  const progress = useMotionValue(0);
  const percent = useTransform(progress, (p) => `${Math.floor(p * 100)}%`);
  const headX = useTransform(progress, (p) => 100 + RADIUS * Math.cos(p * 2 * Math.PI - Math.PI / 2));
  const headY = useTransform(progress, (p) => 100 + RADIUS * Math.sin(p * 2 * Math.PI - Math.PI / 2));

  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [finished, setFinished] = useState(false);
  const [toast, setToast] = useState<Milestone | null>(null);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [messageIndex, setMessageIndex] = useState(0);
  const [ringScope, animateRing] = useAnimate<HTMLDivElement>();
  const rippleSeq = useRef(0);

  const onCompleteRef = useRef(onComplete);
  const fxRef = useRef(fx);
  useEffect(() => {
    onCompleteRef.current = onComplete;
    fxRef.current = fx;
  }, [onComplete, fx]);

  const milestones = useMemo<Milestone[]>(() => {
    const list: Milestone[] = [];
    if (totalSeconds >= 40 && config.milestoneHalf) {
      list.push({ id: "half", at: Math.floor(totalSeconds / 2), text: config.milestoneHalf });
    }
    if (totalSeconds >= 120 && config.milestoneMinute) list.push({ id: "minute", at: 60, text: config.milestoneMinute });
    if (totalSeconds >= 20 && config.milestoneFinal) list.push({ id: "final", at: 10, text: config.milestoneFinal });
    return list;
  }, [totalSeconds, config.milestoneHalf, config.milestoneMinute, config.milestoneFinal]);
  const milestonesRef = useRef(milestones);
  useEffect(() => {
    milestonesRef.current = milestones;
  }, [milestones]);

  // The clock. Time is measured from when the page opened, so a reload or a
  // closed tab starts over, while a locked phone or background tab doesn't.
  useEffect(() => {
    const startedAt = Date.now();
    const fired = new Set<string>();
    let lastSecond = -1;
    let frame = 0;
    let done = false;
    let finishTimer = 0;

    const update = () => {
      if (done) return;
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, totalMs - elapsed);
      progress.set(Math.min(1, elapsed / totalMs));

      const second = Math.ceil(remaining / 1000);
      if (second !== lastSecond) {
        lastSecond = second;
        setSecondsLeft(second);
        const crossed = milestonesRef.current.filter((m) => second <= m.at && !fired.has(m.id));
        if (crossed.length > 0 && second > 0) {
          crossed.forEach((m) => fired.add(m.id));
          // If several were skipped (tab was in the background), show the latest.
          setToast(crossed.reduce((a, b) => (b.at < a.at ? b : a)));
        }
      }

      if (remaining <= 0) {
        done = true;
        setFinished(true);
        finishTimer = window.setTimeout(() => onCompleteRef.current(), 1500);
      }
    };

    // Smooth per-frame ring on capable devices. Low-tier devices skip the
    // frame loop and rely on the interval below to save battery.
    const loop = () => {
      update();
      if (!done && fxRef.current !== "low") frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    // requestAnimationFrame pauses in background tabs; this keeps the tab
    // title and the finish moving.
    const interval = window.setInterval(update, 250);

    return () => {
      done = true;
      cancelAnimationFrame(frame);
      window.clearInterval(interval);
      window.clearTimeout(finishTimer);
    };
  }, [totalMs, progress]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // The browser tab shows the countdown too.
  useEffect(() => {
    document.title = finished ? config.siteTitle : `${formatClock(secondsLeft)} · ${config.countdownTitle}`;
  }, [secondsLeft, finished, config.siteTitle, config.countdownTitle]);
  useEffect(() => {
    return () => {
      document.title = config.siteTitle;
    };
  }, [config.siteTitle]);

  // A heartbeat on every one of the last ten seconds.
  useEffect(() => {
    if (fx === "low" || finished || secondsLeft > 10 || secondsLeft <= 0 || !ringScope.current) return;
    animateRing(ringScope.current, { scale: [1, 1.045, 1] }, { duration: 0.42, ease: "easeOut" });
  }, [secondsLeft, finished, fx, animateRing, ringScope]);

  const messages = config.waitingMessages;
  useEffect(() => {
    if (messages.length < 2) return;
    const id = window.setInterval(() => setMessageIndex((i) => (i + 1) % messages.length), 6000);
    return () => window.clearInterval(id);
  }, [messages.length]);

  const spawnRipple = (event: PointerEvent<HTMLElement>) => {
    if (fx === "low") return;
    const rect = event.currentTarget.getBoundingClientRect();
    rippleSeq.current += 1;
    const ripple = { id: rippleSeq.current, x: event.clientX - rect.left, y: event.clientY - rect.top };
    setRipples((list) => [...list.slice(-5), ripple]);
  };

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;

  return (
    <motion.section
      className="safe-pad relative flex min-h-full w-full select-none flex-col items-center justify-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={
        fx === "high"
          ? { opacity: 0, scale: 0.94, filter: "blur(10px)" }
          : { opacity: 0, scale: fx === "medium" ? 0.96 : 1 }
      }
      transition={{ duration: 0.55, ease: EASE_OUT }}
      onPointerDown={spawnRipple}
    >
      {fx !== "low" && <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />}

      {ripples.map((ripple) => (
        <motion.span
          key={ripple.id}
          aria-hidden
          className="pointer-events-none absolute size-40 rounded-full border border-neutral-950/35"
          style={{ left: ripple.x - 80, top: ripple.y - 80 }}
          initial={{ scale: 0.1, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          onAnimationComplete={() => setRipples((list) => list.filter((r) => r.id !== ripple.id))}
        />
      ))}

      <div className="relative z-10 flex w-full max-w-xl flex-col items-center gap-[clamp(1rem,3.4svh,2rem)] text-center">
        {config.countdownBadge && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5, ease: EASE_OUT }}
            className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-[13px] font-medium text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
          >
            <span className="relative flex size-2">
              {fx !== "low" && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neutral-950 opacity-40" />
              )}
              <span className="relative inline-flex size-2 rounded-full bg-neutral-950" />
            </span>
            {config.countdownBadge}
          </motion.div>
        )}

        <motion.div
          ref={ringScope}
          className="relative aspect-square w-[min(74vw,20rem,42svh)]"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: EASE_OUT }}
        >
          {fx !== "low" && (
            <motion.div
              aria-hidden
              className="absolute inset-[10%] rounded-full bg-neutral-950/[0.05] blur-2xl"
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
          <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="#ececec" strokeWidth="3" />
            <motion.circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke="#0a0a0a"
              strokeWidth={finished ? 5 : 4}
              strokeLinecap="round"
              transform="rotate(-90 100 100)"
              style={{ pathLength: progress }}
            />
            {fx !== "low" && !finished && <motion.circle r="5.5" fill="#0a0a0a" cx={headX} cy={headY} />}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <AnimatePresence mode="wait" initial={false}>
              {finished ? (
                <motion.svg
                  key="done"
                  viewBox="0 0 24 24"
                  className="size-[36%] text-neutral-950"
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 18 }}
                  aria-label="Countdown finished"
                >
                  <motion.path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.45, delay: 0.1, ease: "easeOut" }}
                  />
                </motion.svg>
              ) : (
                <motion.div
                  key="clock"
                  role="timer"
                  aria-label={`${minutes} minutes ${seconds} seconds left`}
                  className="flex flex-col items-center"
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.25 }}
                >
                  <div className="text-[clamp(3.1rem,15.5vw,5.4rem)] font-semibold leading-none tracking-[-0.04em]">
                    <RollingClock value={formatClock(secondsLeft)} />
                  </div>
                  <motion.span className="mt-2 font-mono text-xs tracking-wide text-neutral-400">{percent}</motion.span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {finished && fx === "high" && <Burst />}
        </motion.div>

        <motion.div
          className="flex flex-col items-center gap-2 px-2"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6, ease: EASE_OUT }}
        >
          <h1 className="text-balance text-[clamp(1.45rem,5.6vw,2.1rem)] font-semibold leading-tight tracking-tight">
            {config.countdownTitle}
          </h1>
          {config.countdownSubtitle && (
            <p className="text-balance text-[clamp(0.95rem,3.8vw,1.1rem)] text-neutral-500">{config.countdownSubtitle}</p>
          )}
        </motion.div>

        {messages.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.6, ease: EASE_OUT }}
            className="flex min-h-[3.25rem] w-full max-w-sm items-center justify-center rounded-2xl border border-neutral-200/80 bg-white px-5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={messageIndex}
                className="text-balance text-sm text-neutral-700"
                initial={{ opacity: 0, y: fx === "low" ? 0 : 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: fx === "low" ? 0 : -10 }}
                transition={{ duration: 0.35 }}
              >
                {messages[messageIndex % messages.length]}
              </motion.p>
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-20 flex justify-center px-4">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ opacity: 0, y: -16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="rounded-full bg-neutral-950 px-4 py-2 text-sm font-medium text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.6)]"
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}

const BURST_DOTS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  return { x: Math.cos(angle) * 150, y: Math.sin(angle) * 150 };
});

function Burst() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {BURST_DOTS.map((dot, i) => (
        <motion.span
          key={i}
          className="absolute left-1/2 top-1/2 -ml-1 -mt-1 size-2 rounded-full bg-neutral-950"
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: dot.x, y: dot.y, opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.9, ease: EASE_OUT }}
        />
      ))}
    </div>
  );
}
