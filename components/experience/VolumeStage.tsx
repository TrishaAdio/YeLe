"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect } from "react";
import type { SiteConfig } from "@/lib/config";
import { useFx } from "./performance";

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

type Props = {
  config: SiteConfig;
  onReady: () => void;
};

export function VolumeStage({ config, onReady }: Props) {
  const fx = useFx();
  const rise = (delay: number) => ({
    initial: { opacity: 0, y: fx === "low" ? 0 : 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay, duration: 0.6, ease: EASE_OUT },
  });

  return (
    <motion.section
      className="safe-pad relative flex min-h-full w-full flex-col items-center justify-center overflow-hidden"
      initial={fx === "high" ? { opacity: 0, scale: 0.94, filter: "blur(12px)" } : { opacity: 0, scale: fx === "low" ? 1 : 0.96 }}
      animate={fx === "high" ? { opacity: 1, scale: 1, filter: "blur(0px)" } : { opacity: 1, scale: 1 }}
      exit={fx === "high" ? { opacity: 0, y: -20, filter: "blur(8px)" } : { opacity: 0, y: fx === "low" ? 0 : -16 }}
      transition={{ duration: 0.65, ease: EASE_OUT }}
    >
      {fx !== "low" && <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />}

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-[clamp(1.25rem,4svh,2.25rem)] text-center">
        <Speaker />

        <motion.div className="flex flex-col items-center gap-2.5 px-2" {...rise(0.25)}>
          <h1 className="text-balance text-[clamp(1.5rem,6vw,2.25rem)] font-semibold leading-tight tracking-tight">
            {config.volumeTitle}
          </h1>
          {config.volumeSubtitle && (
            <p className="text-balance text-[clamp(0.95rem,3.8vw,1.1rem)] text-neutral-500">{config.volumeSubtitle}</p>
          )}
        </motion.div>

        <motion.div className="w-full px-2" {...rise(0.45)}>
          <VolumeMeter />
        </motion.div>

        <motion.div className="flex flex-col items-center gap-3" {...rise(0.85)}>
          <motion.button
            type="button"
            onClick={onReady}
            whileHover={fx === "low" ? undefined : { scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            className="group inline-flex h-14 items-center gap-3 rounded-full bg-neutral-950 pl-8 pr-6 text-base font-semibold text-white shadow-[0_14px_34px_-14px_rgba(0,0,0,0.7)] outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/20"
          >
            {config.volumeButton}
            <span className="grid size-8 place-items-center rounded-full bg-white/15 transition-transform group-hover:translate-x-0.5">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </motion.button>
          {config.volumeHint && <p className="text-sm text-neutral-500">{config.volumeHint}</p>}
        </motion.div>
      </div>
    </motion.section>
  );
}

function Speaker() {
  const fx = useFx();
  return (
    <div className="relative grid size-28 place-items-center">
      {fx !== "low" &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={i}
            aria-hidden
            className="absolute inset-0 rounded-full border border-neutral-950/25"
            initial={{ scale: 1, opacity: 0 }}
            animate={{ scale: [1, 1.9], opacity: [0.55, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: 0.6 + i * 0.8, ease: "easeOut" }}
          />
        ))}
      <motion.div
        className="relative grid size-28 place-items-center rounded-full bg-neutral-950 text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.65)]"
        initial={{ scale: fx === "low" ? 1 : 0, rotate: fx === "low" ? 0 : -25 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 240, damping: 16 }}
      >
        <svg viewBox="0 0 24 24" className="size-12" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" strokeLinejoin="round" />
          <motion.path
            d="M15.5 8.5a5 5 0 0 1 0 7"
            strokeLinecap="round"
            animate={fx === "low" ? undefined : { opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.path
            d="M18.5 5.5a9.5 9.5 0 0 1 0 13"
            strokeLinecap="round"
            animate={fx === "low" ? undefined : { opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
          />
        </svg>
      </motion.div>
    </div>
  );
}

/** A volume slider that keeps sliding up into the 30–40% zone. */
function VolumeMeter() {
  const level = useMotionValue(0);
  const width = useTransform(level, (v) => `${v}%`);
  const label = useTransform(level, (v) => `${Math.round(v)}%`);
  const zoneGlow = useTransform(level, [28, 32, 38, 42], [0, 1, 1, 0]);
  const zoneOpacity = useTransform(zoneGlow, [0, 1], [0.55, 1]);
  const badgeScale = useTransform(zoneGlow, [0, 1], [0.92, 1.06]);

  useEffect(() => {
    const controls = animate(level, [0, 35, 35, 0], {
      duration: 3.8,
      times: [0, 0.42, 0.86, 1],
      ease: ["easeOut", "linear", "easeIn"],
      repeat: Infinity,
      repeatDelay: 0.35,
      delay: 0.6,
    });
    return () => controls.stop();
  }, [level]);

  return (
    <div className="mx-auto w-full max-w-sm" aria-hidden>
      <div className="mb-3 flex items-center justify-between text-neutral-400">
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        </svg>
        <motion.span className="font-mono text-sm font-medium text-neutral-950 tabular-nums">{label}</motion.span>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.5 9.5 0 0 1 0 13" strokeLinecap="round" />
        </svg>
      </div>

      <div className="relative h-3 rounded-full bg-neutral-200">
        <motion.div
          className="absolute -inset-y-2 left-[30%] w-[10%] rounded-lg border-2 border-dashed border-neutral-950/60 bg-neutral-950/[0.06]"
          style={{ opacity: zoneOpacity }}
        />
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-neutral-950" style={{ width }} />
        <motion.div
          className="absolute top-1/2 -ml-3 -mt-3 size-6 rounded-full border-2 border-neutral-950 bg-white shadow-[0_4px_12px_rgba(0,0,0,0.25)]"
          style={{ left: width }}
        />
      </div>

      <div className="relative mt-3 h-6">
        <motion.span
          className="absolute left-[35%] inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-neutral-950 px-2.5 py-0.5 text-xs font-semibold text-white"
          style={{ scale: badgeScale }}
        >
          30–40%
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3}>
            <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </motion.span>
      </div>
    </div>
  );
}
