"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { captchaClipUrl } from "@/lib/config";

export type CaptchaAudioState = "idle" | "loading" | "playing" | "error";
export type RevealAudioState = "idle" | "playing" | "blocked" | "ended";

/** Seconds of a clip someone must hear (or the clip ends) before they can answer. */
const HEARD_AFTER_SECONDS = 1.1;

/**
 * Owns the two <audio> elements:
 *  - captcha: plays the spoken numbers (the ten clips are prefetched into memory)
 *  - reveal:  the owner's sound, created early so browsers can buffer it
 *
 * Browsers only allow sound after a tap, so playNumber/playReveal must be
 * called straight from click handlers.
 */
export function useAudioEngine(revealSrc: string, loop: boolean) {
  const captchaRef = useRef<HTMLAudioElement | null>(null);
  const revealRef = useRef<HTMLAudioElement | null>(null);
  const clipsRef = useRef(new Map<number, string>());
  const challengeRef = useRef<number | null>(null);

  const [captchaState, setCaptchaState] = useState<CaptchaAudioState>("idle");
  const [heardChallenge, setHeardChallenge] = useState<number | null>(null);
  const [revealState, setRevealState] = useState<RevealAudioState>("idle");

  useEffect(() => {
    const el = new Audio();
    el.preload = "auto";
    const markHeard = () => setHeardChallenge(challengeRef.current);
    const onPlaying = () => setCaptchaState("playing");
    const onWaiting = () => setCaptchaState("loading");
    const onTime = () => {
      if (el.currentTime >= HEARD_AFTER_SECONDS) markHeard();
    };
    const onEnded = () => {
      markHeard();
      setCaptchaState("idle");
    };
    const onError = () => {
      if (!el.getAttribute("src")) return;
      markHeard();
      setCaptchaState("error");
    };
    el.addEventListener("playing", onPlaying);
    el.addEventListener("waiting", onWaiting);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    captchaRef.current = el;

    // Pull the ten small clips into memory so the captcha works instantly,
    // even on a flaky connection.
    const clips = clipsRef.current;
    const created: string[] = [];
    let cancelled = false;
    // Wait a moment so the clips don't compete with the first page load.
    const prefetchTimer = window.setTimeout(async () => {
      for (let n = 1; n <= 10; n += 1) {
        try {
          const response = await fetch(captchaClipUrl(n));
          if (!response.ok) continue;
          const blob = await response.blob();
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          created.push(url);
          clips.set(n, url);
        } catch {
          // The network URL is used as a fallback.
        }
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(prefetchTimer);
      el.pause();
      el.removeEventListener("playing", onPlaying);
      el.removeEventListener("waiting", onWaiting);
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
      captchaRef.current = null;
      clips.clear();
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    const el = new Audio();
    el.preload = "auto";
    el.loop = loop;
    el.src = revealSrc;
    const onPlaying = () => setRevealState("playing");
    const onEnded = () => setRevealState("ended");
    el.addEventListener("playing", onPlaying);
    el.addEventListener("ended", onEnded);
    revealRef.current = el;
    return () => {
      el.pause();
      el.removeEventListener("playing", onPlaying);
      el.removeEventListener("ended", onEnded);
      revealRef.current = null;
    };
  }, [revealSrc, loop]);

  const playNumber = useCallback((n: number, challengeId: number) => {
    const el = captchaRef.current;
    if (!el) return;
    challengeRef.current = challengeId;
    el.pause();
    el.src = clipsRef.current.get(n) ?? captchaClipUrl(n);
    setCaptchaState("loading");
    el.play()?.catch((error: unknown) => {
      // AbortError just means a newer clip replaced this one.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setHeardChallenge(challengeId);
      setCaptchaState("error");
    });
  }, []);

  const stopCaptcha = useCallback(() => {
    captchaRef.current?.pause();
    setCaptchaState("idle");
  }, []);

  /** iOS only buffers media after a tap; call this from one early. */
  const warmUpReveal = useCallback(() => {
    const el = revealRef.current;
    if (!el) return;
    if (el.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA && el.networkState !== HTMLMediaElement.NETWORK_LOADING) {
      el.load();
    }
  }, []);

  const playReveal = useCallback(() => {
    const el = revealRef.current;
    if (!el) return;
    try {
      el.currentTime = 0;
    } catch {
      // Not seekable yet; it starts from the beginning anyway.
    }
    el.play()
      ?.then(() => setRevealState("playing"))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setRevealState("blocked");
      });
  }, []);

  return { captchaState, heardChallenge, revealState, playNumber, stopCaptcha, warmUpReveal, playReveal };
}

/** Keeps the screen awake where supported (Chrome, Safari 16.4+, Firefox 126+). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;
    let pending = false;

    const acquire = async () => {
      if (disposed || pending || document.visibilityState !== "visible") return;
      if (sentinel && !sentinel.released) return;
      pending = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (disposed) await lock.release();
        else sentinel = lock;
      } catch {
        // Denied (battery saver, iframe, no permission). Nothing to do.
      } finally {
        pending = false;
      }
    };

    void acquire();
    const onVisibility = () => void acquire();
    // Some browsers only grant the lock after the user interacts.
    const onPointer = () => void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onPointer, { passive: true });
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onPointer);
      sentinel?.release().catch(() => undefined);
    };
  }, [enabled]);
}

/** Shows the browser's "Leave site?" prompt while the visitor would lose progress. */
export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers need returnValue set to show the prompt.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}

/** Decodes an image ahead of time so the reveal shows it instantly. */
export function useDecodedImage(src: string | null, when: boolean) {
  const imageRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src || !when) return;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img.decode?.().catch(() => undefined);
    imageRef.current = img;
  }, [src, when]);
}
