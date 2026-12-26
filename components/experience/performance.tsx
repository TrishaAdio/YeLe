"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Animation quality tiers.
 *  high   - everything: blur transitions, particles, ripples, ambient loops
 *  medium - same motion without the expensive bits (blur filters, most particles)
 *  low    - simple fades only; used for weak devices and reduced-motion users
 */
export type FxTier = "high" | "medium" | "low";

export type DeviceReport = {
  tier: FxTier;
  source: "auto" | "override" | "reduced-motion";
  cores?: number;
  memoryGb?: number;
  gpu?: string;
  saveData?: boolean;
  fps?: number;
};

const ORDER: FxTier[] = ["low", "medium", "high"];
const rank = (tier: FxTier) => ORDER.indexOf(tier);
const lower = (a: FxTier, b: FxTier): FxTier => (rank(a) <= rank(b) ? a : b);
const stepDown = (tier: FxTier): FxTier => ORDER[Math.max(0, rank(tier) - 1)];

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i;

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

function readGpuRenderer(): string | undefined {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") as WebGLRenderingContext | null;
    if (!gl) return "none";
    let renderer = gl.getParameter(gl.RENDERER) as unknown;
    // Chromium masks RENDERER; the debug extension has the real name.
    if (typeof renderer !== "string" || /webkit webgl/i.test(renderer)) {
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      if (debug) renderer = gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof renderer === "string" ? renderer : undefined;
  } catch {
    return undefined;
  }
}

function isAppleMobile(): boolean {
  const ua = navigator.userAgent;
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** First guess from what the browser tells us about the hardware. */
function estimateFromSpecs(): { tier: FxTier; confident: boolean; report: DeviceReport } {
  const nav = navigator as NavigatorWithHints;
  const cores = nav.hardwareConcurrency || undefined;
  const memoryGb = nav.deviceMemory;
  const saveData = nav.connection?.saveData === true;
  const gpu = readGpuRenderer();

  let tier: FxTier = "high";
  let confident = false;

  if (gpu === "none" || (gpu && SOFTWARE_GPU.test(gpu))) {
    tier = "low";
    confident = true;
  }
  if (memoryGb !== undefined) {
    confident = true;
    if (memoryGb <= 2) tier = lower(tier, "low");
    else if (memoryGb < 8) tier = lower(tier, "medium");
  }
  // iOS doesn't report reliable core counts; the frame-rate probe decides there.
  if (cores !== undefined && !isAppleMobile()) {
    if (cores <= 2) tier = lower(tier, "low");
    else if (cores <= 4) tier = lower(tier, "medium");
  }
  if (saveData) tier = lower(tier, "medium");

  return { tier, confident, report: { tier, source: "auto", cores, memoryGb, gpu, saveData } };
}

/** Measures real frame times while the page animates. */
function sampleFrames(durationMs: number): Promise<{ fps: number; jank: number } | null> {
  return new Promise((resolve) => {
    if (document.visibilityState !== "visible") return resolve(null);
    const deltas: number[] = [];
    let start = 0;
    let last = 0;
    const step = (now: number) => {
      if (document.visibilityState !== "visible") return resolve(null);
      if (start === 0) {
        start = now;
      } else {
        deltas.push(now - last);
      }
      last = now;
      if (now - start < durationMs) {
        requestAnimationFrame(step);
        return;
      }
      const total = deltas.reduce((sum, d) => sum + d, 0);
      if (deltas.length < 5 || total <= 0) return resolve(null);
      resolve({
        fps: deltas.length / (total / 1000),
        jank: deltas.filter((d) => d > 50).length / deltas.length,
      });
    };
    requestAnimationFrame(step);
  });
}

function readOverride(): FxTier | null {
  try {
    const value = new URLSearchParams(window.location.search).get("fx");
    return value === "high" || value === "medium" || value === "low" ? value : null;
  } catch {
    return null;
  }
}

const PerformanceContext = createContext<{ tier: FxTier; report: DeviceReport | null }>({
  tier: "medium",
  report: null,
});

export function useFx(): FxTier {
  return useContext(PerformanceContext).tier;
}

export function useDeviceReport(): DeviceReport | null {
  return useContext(PerformanceContext).report;
}

/**
 * Picks the animation tier for this device: a spec-based guess first, then
 * a frame-rate probe that steps the tier down if the device can't keep up.
 * Add ?fx=high|medium|low to the URL to force a tier.
 */
export function PerformanceProvider({ children }: { children: ReactNode }) {
  // Server render and first client render agree on "medium"; the real tier
  // is chosen right after hydration.
  const [state, setState] = useState<{ tier: FxTier; report: DeviceReport | null }>({
    tier: "medium",
    report: null,
  });

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const apply = (report: DeviceReport) => {
      if (cancelled) return;
      document.documentElement.dataset.fx = report.tier;
      setState({ tier: report.tier, report });
    };

    const override = readOverride();
    const spec = estimateFromSpecs();
    if (override) {
      apply({ ...spec.report, tier: override, source: "override" });
      return () => {
        cancelled = true;
      };
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      apply({ ...spec.report, tier: "low", source: "reduced-motion" });
      return () => {
        cancelled = true;
      };
    }

    let report = spec.report;
    apply(report);

    let firstSample = true;
    let badStreak = 0;
    const probe = async () => {
      if (cancelled) return;
      const sample = await sampleFrames(firstSample ? 1200 : 900);
      if (cancelled) return;
      if (sample) {
        const fps = Math.round(sample.fps);
        let next = report.tier;
        if (sample.fps < 22 || sample.jank > 0.25) {
          next = "low";
          badStreak = 0;
        } else if (sample.fps < 42 || sample.jank > 0.1) {
          badStreak += 1;
          // One slow sample can be a hiccup (GC, font load); two in a row is a pattern.
          if (badStreak >= 2 || firstSample) {
            next = stepDown(report.tier);
            badStreak = 0;
          }
        } else {
          badStreak = 0;
          // Devices that hide their specs (Safari, Firefox) can earn "high",
          // unless the visitor asked to save data.
          const canUpgrade = firstSample && !spec.confident && !spec.report.saveData;
          if (canUpgrade && sample.fps >= 55 && sample.jank < 0.03) next = "high";
        }
        firstSample = false;
        report = { ...report, tier: next, fps };
        apply(report);
      }
      if (report.tier !== "low") timers.push(window.setTimeout(probe, 12_000));
    };
    // Wait for hydration and the entrance animations before measuring.
    timers.push(window.setTimeout(probe, 2500));

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return <PerformanceContext value={state}>{children}</PerformanceContext>;
}
