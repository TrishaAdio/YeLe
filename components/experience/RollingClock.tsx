"use client";

import { AnimatePresence, motion, type TargetAndTransition } from "motion/react";
import { useFx, type FxTier } from "./performance";

/** "04:59" with each digit rolling into place when it changes. */
export function RollingClock({ value }: { value: string }) {
  const fx = useFx();
  return (
    <span className="inline-flex items-center tabular-nums" aria-hidden>
      {value.split("").map((char, index) =>
        char === ":" ? (
          <span key={`colon-${index}`} className="inline-block w-[0.3em] -translate-y-[0.07em] text-center">
            :
          </span>
        ) : (
          <Digit key={`digit-${index}`} char={char} fx={fx} />
        ),
      )}
    </span>
  );
}

function Digit({ char, fx }: { char: string; fx: FxTier }) {
  if (fx === "low") {
    return <span className="inline-block w-[0.62em] text-center">{char}</span>;
  }

  const blur = fx === "high";
  const enter: TargetAndTransition = blur
    ? { y: "-75%", opacity: 0, filter: "blur(6px)" }
    : { y: "-75%", opacity: 0 };
  const exit: TargetAndTransition = blur ? { y: "75%", opacity: 0, filter: "blur(6px)" } : { y: "75%", opacity: 0 };
  const settle: TargetAndTransition = blur ? { y: "0%", opacity: 1, filter: "blur(0px)" } : { y: "0%", opacity: 1 };

  return (
    <span className="relative inline-block h-[1.15em] w-[0.62em] overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.span
          key={char}
          className="absolute inset-0 flex items-center justify-center"
          initial={enter}
          animate={settle}
          exit={exit}
          transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.8 }}
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
