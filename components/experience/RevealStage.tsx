"use client";

import { AnimatePresence, motion } from "motion/react";
import type { SiteConfig } from "@/lib/config";
import type { RevealAudioState } from "./hooks";
import { useFx, type FxTier } from "./performance";

type Props = {
  config: SiteConfig;
  audioState: RevealAudioState;
  onPlaySound: () => void;
};

export function RevealStage({ config, audioState, onPlaySound }: Props) {
  const fx = useFx();
  const photo = config.revealImageUrl;
  const needsTap = audioState === "blocked";

  return (
    <motion.div
      className="fixed inset-0 z-50 overflow-hidden bg-black"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      onClick={needsTap ? onPlaySound : undefined}
    >
      {photo ? (
        <motion.img
          src={photo}
          alt={config.revealCaption || "Surprise"}
          draggable={false}
          className={`absolute inset-0 h-full w-full select-none ${config.revealFit === "contain" ? "object-contain" : "object-cover"}`}
          initial={{ scale: fx === "low" ? 1 : 1.14, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: fx === "low" ? 0.25 : 0.75, ease: [0.16, 1, 0.3, 1] }}
        />
      ) : (
        <DefaultCelebration caption={config.revealCaption} fx={fx} />
      )}

      {/* Camera-flash style burst as the photo appears */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-white"
        initial={{ opacity: fx === "low" ? 0.6 : 0.95 }}
        animate={{ opacity: 0 }}
        transition={{ duration: fx === "low" ? 0.3 : 0.8, ease: "easeOut" }}
      />

      {photo && config.revealCaption && (
        <motion.p
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-24 text-center text-[clamp(1.5rem,6vw,2.5rem)] font-semibold tracking-tight text-white [text-shadow:0_2px_24px_rgba(0,0,0,0.5)]"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          {config.revealCaption}
        </motion.p>
      )}

      <AnimatePresence>
        {(needsTap || audioState === "ended") && (
          <motion.button
            key={needsTap ? "tap" : "again"}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onPlaySound();
            }}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ delay: needsTap ? 0.2 : 1, duration: 0.4 }}
            className="absolute left-1/2 top-[max(1.25rem,env(safe-area-inset-top))] inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-neutral-950 shadow-lg backdrop-blur"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
              {needsTap ? (
                <>
                  <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" strokeLinejoin="round" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.5 9.5 0 0 1 0 13" strokeLinecap="round" />
                </>
              ) : (
                <path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
            {needsTap ? "Tap for sound" : "Play sound again"}
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

const CONFETTI_COLORS = ["#ffffff", "#facc15", "#f472b6", "#60a5fa", "#34d399", "#fb923c"];

// Deterministic "random" numbers so renders stay pure.
function noise(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const CONFETTI = Array.from({ length: 56 }, (_, i) => ({
  left: noise(i, 1) * 100,
  delay: noise(i, 2) * 1.4,
  duration: 2.8 + noise(i, 3) * 2.4,
  size: 6 + noise(i, 4) * 8,
  spin: 360 + noise(i, 5) * 720,
  drift: (noise(i, 6) - 0.5) * 140,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

function DefaultCelebration({ caption, fx }: { caption: string; fx: FxTier }) {
  const pieces = fx === "high" ? CONFETTI : fx === "medium" ? CONFETTI.slice(0, 22) : [];
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_38%,#262626,#000_70%)] px-6 text-center text-white">
      {pieces.map((piece, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute top-0 rounded-[2px]"
          style={{ left: `${piece.left}%`, width: piece.size, height: piece.size * 0.45, background: piece.color }}
          initial={{ y: "-8vh", x: 0, rotate: 0 }}
          animate={{ y: "108vh", x: piece.drift, rotate: piece.spin }}
          transition={{ duration: piece.duration, delay: piece.delay, repeat: Infinity, ease: "linear" }}
        />
      ))}
      <motion.div
        className="text-[5.5rem] leading-none"
        initial={{ scale: fx === "low" ? 1 : 0, rotate: fx === "low" ? 0 : -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.15 }}
        aria-hidden
      >
        🎉
      </motion.div>
      <motion.h1
        className="mt-6 text-[clamp(2rem,9vw,3.25rem)] font-semibold tracking-tight"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.6 }}
      >
        You made it!
      </motion.h1>
      <motion.p
        className="mt-2 max-w-sm text-balance text-white/70"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6, duration: 0.6 }}
      >
        {caption || "Thanks for waiting so patiently."}
      </motion.p>
    </div>
  );
}
