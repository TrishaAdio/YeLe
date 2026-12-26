"use client";

import { AnimatePresence, MotionConfig } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { DEFAULT_REVEAL_SOUND, type SiteConfig } from "@/lib/config";
import { CaptchaStage, type Challenge, type Feedback } from "./CaptchaStage";
import { CountdownStage } from "./CountdownStage";
import { useAudioEngine, useDecodedImage, useLeaveGuard, useWakeLock } from "./hooks";
import { PerformanceProvider, useDeviceReport, useFx } from "./performance";
import { RevealStage } from "./RevealStage";
import { VolumeStage } from "./VolumeStage";

type Stage = "countdown" | "volume" | "captcha" | "reveal";

type Props = {
  config: SiteConfig;
  /** Overrides the configured duration (used by the admin preview). */
  countdownSeconds?: number;
  preview?: boolean;
};

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** A random number 1–10 plus two other numbers, shuffled. */
function createChallenge(id: number, avoid?: number): Challenge {
  let answer = randomInt(1, 10);
  while (answer === avoid) answer = randomInt(1, 10);
  const options = new Set([answer]);
  while (options.size < 3) options.add(randomInt(1, 10));
  const shuffled = [...options];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return { id, answer, options: shuffled };
}

function enterFullscreen() {
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (document.fullscreenElement) return;
  try {
    if (root.requestFullscreen) {
      root.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
    } else {
      root.webkitRequestFullscreen?.();
    }
  } catch {
    // iPhone Safari has no fullscreen for pages; the reveal covers the screen anyway.
  }
}

export function Experience(props: Props) {
  return (
    <PerformanceProvider>
      <ExperienceInner {...props} />
    </PerformanceProvider>
  );
}

function ExperienceInner({ config, countdownSeconds, preview = false }: Props) {
  const fx = useFx();
  const totalSeconds = countdownSeconds ?? config.countdownSeconds;
  const [stage, setStage] = useState<Stage>("countdown");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const challengeSeq = useRef(0);
  const retryTimer = useRef<number | undefined>(undefined);

  const audio = useAudioEngine(config.revealAudioUrl ?? DEFAULT_REVEAL_SOUND, config.revealLoop);
  const { playNumber, stopCaptcha, warmUpReveal, playReveal } = audio;

  useWakeLock(true);
  useLeaveGuard(stage !== "reveal");
  useDecodedImage(config.revealImageUrl, stage !== "countdown");
  // Start fetching the photo early, at low priority, so the reveal is instant.
  if (config.revealImageUrl) preload(config.revealImageUrl, { as: "image", fetchPriority: "low" });

  useEffect(() => () => window.clearTimeout(retryTimer.current), []);

  const nextChallenge = useCallback((avoid?: number) => {
    challengeSeq.current += 1;
    return createChallenge(challengeSeq.current, avoid);
  }, []);

  const startChallenge = useCallback(
    (avoid?: number) => {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = undefined;
      const next = nextChallenge(avoid);
      setChallenge(next);
      setFeedback(null);
      playNumber(next.answer, next.id);
    },
    [nextChallenge, playNumber],
  );

  // Runs inside the "I'm ready" tap, which unlocks audio on every browser.
  const startCaptcha = useCallback(() => {
    warmUpReveal();
    startChallenge();
    setStage("captcha");
  }, [startChallenge, warmUpReveal]);

  const replay = useCallback(() => {
    // A new number is about to play after a wrong answer.
    if (retryTimer.current !== undefined) return;
    if (challenge) playNumber(challenge.answer, challenge.id);
  }, [challenge, playNumber]);

  const pick = useCallback(
    (n: number) => {
      if (!challenge || feedback?.kind === "correct") return;
      if (n === challenge.answer) {
        setFeedback({ kind: "correct", pick: n, challengeId: challenge.id });
        stopCaptcha();
        // Sound and fullscreen must start inside this tap.
        playReveal();
        if (config.revealFullscreen) enterFullscreen();
        setStage("reveal");
        return;
      }
      setFeedback({ kind: "wrong", pick: n, challengeId: challenge.id });
      stopCaptcha();
      const failed = challenge.answer;
      retryTimer.current = window.setTimeout(() => {
        retryTimer.current = undefined;
        const next = nextChallenge(failed);
        setChallenge(next);
        playNumber(next.answer, next.id);
      }, 900);
    },
    [challenge, feedback, stopCaptcha, playReveal, config.revealFullscreen, nextChallenge, playNumber],
  );

  return (
    <MotionConfig reducedMotion="user">
      <main className="fixed inset-0 overflow-y-auto overflow-x-hidden bg-white text-neutral-950" data-stage={stage} data-fx={fx}>
        <AnimatePresence mode="wait">
          {stage === "countdown" && (
            <CountdownStage key="countdown" totalSeconds={totalSeconds} config={config} onComplete={() => setStage("volume")} />
          )}
          {stage === "volume" && <VolumeStage key="volume" config={config} onReady={startCaptcha} />}
          {stage === "captcha" && challenge && (
            <CaptchaStage
              key="captcha"
              config={config}
              challenge={challenge}
              audioState={audio.captchaState}
              canAnswer={audio.heardChallenge === challenge.id}
              feedback={feedback}
              onPlay={replay}
              onNewNumber={() => startChallenge(challenge.answer)}
              onPick={pick}
            />
          )}
        </AnimatePresence>

        {stage === "reveal" && <RevealStage config={config} audioState={audio.revealState} onPlaySound={playReveal} />}

        {preview && <PreviewBadge seconds={totalSeconds} />}
      </main>
    </MotionConfig>
  );
}

function PreviewBadge({ seconds }: { seconds: number }) {
  const report = useDeviceReport();
  const details = report
    ? [
        `fx: ${report.tier}${report.source !== "auto" ? ` (${report.source})` : ""}`,
        report.fps ? `${report.fps} fps` : null,
        report.cores ? `${report.cores} cores` : null,
        report.memoryGb ? `${report.memoryGb} GB` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "measuring device…";
  return (
    <div className="pointer-events-none fixed left-3 top-3 z-[60] flex flex-col gap-1 sm:left-4 sm:top-4">
      <Link
        href="/baap"
        className="pointer-events-auto inline-flex w-fit items-center gap-2 rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-neutral-950 shadow"
      >
        Preview · {seconds}s countdown · back to admin
      </Link>
      <span className="w-fit rounded-full bg-neutral-950/80 px-3 py-1 font-mono text-[11px] text-white">{details}</span>
    </div>
  );
}
