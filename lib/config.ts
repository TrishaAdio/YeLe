import { z } from "zod";
import { PROXIED_MEDIA_PREFIX, parseProxiedMediaName } from "@/lib/media";

/** Cache tag for everything rendered from the site config. */
export const SITE_CONFIG_TAG = "site-config";

export const COUNTDOWN_MIN_SECONDS = 5;
export const COUNTDOWN_MAX_SECONDS = 60 * 60;
export const MAX_WAITING_MESSAGES = 30;

/** Bundled sound used when the owner has not uploaded one. */
export const DEFAULT_REVEAL_SOUND = "/sounds/celebrate.mp3";

export function captchaClipUrl(n: number): string {
  return `/captcha/${n}.mp3`;
}

/**
 * Media must come from our own storage: a Vercel Blob URL, or our media
 * route (Netlify Blobs and local storage). This keeps arbitrary URLs (and
 * `javascript:` tricks) out of the public page.
 */
export function isAllowedMediaUrl(value: string): boolean {
  if (value.startsWith(PROXIED_MEDIA_PREFIX)) {
    return parseProxiedMediaName(value.slice(PROXIED_MEDIA_PREFIX.length)) !== null;
  }
  return isVercelBlobUrl(value);
}

export function isVercelBlobUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number) => z.string().trim().min(1, "This field can't be empty").max(max);
const mediaUrl = z.string().max(2048).refine(isAllowedMediaUrl, "Unsupported media URL");

export const siteConfigSchema = z.object({
  // Link preview + browser tab
  siteTitle: requiredText(80),
  siteDescription: text(200),

  // Countdown screen
  countdownSeconds: z.number().int().min(COUNTDOWN_MIN_SECONDS).max(COUNTDOWN_MAX_SECONDS),
  countdownBadge: text(60),
  countdownTitle: requiredText(120),
  countdownSubtitle: text(200),
  waitingMessages: z.array(z.string().trim().min(1).max(140)).max(MAX_WAITING_MESSAGES),
  milestoneHalf: text(80),
  milestoneMinute: text(80),
  milestoneFinal: text(80),

  // Volume screen
  volumeTitle: requiredText(120),
  volumeSubtitle: text(200),
  volumeButton: requiredText(40),
  volumeHint: text(120),

  // Captcha screen
  captchaTitle: requiredText(120),
  captchaSubtitle: text(200),
  captchaWrong: text(120),

  // Reveal
  revealImageUrl: mediaUrl.nullable(),
  revealAudioUrl: mediaUrl.nullable(),
  revealCaption: text(200),
  revealFit: z.enum(["cover", "contain"]),
  revealLoop: z.boolean(),
  revealFullscreen: z.boolean(),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;

export const DEFAULT_TEXTS = {
  siteTitle: "A little surprise is waiting for you",
  siteDescription: "Keep the page open until the countdown ends to unlock it.",
  countdownBadge: "Keep this page open",
  countdownTitle: "Please don't close this page",
  countdownSubtitle: "Otherwise the countdown will reset.",
  waitingMessages: [
    "Good things come to those who wait ✨",
    "Your surprise is getting ready…",
    "Perfect moment for a sip of water 💧",
    "Breathe in… and slowly breathe out 🌿",
    "Tap anywhere for a little magic",
    "Patience level: legendary 🏆",
    "Still here? You're doing amazing 💛",
    "Almost there. Don't switch off your screen 👀",
  ],
  milestoneHalf: "Halfway there! 🎉",
  milestoneMinute: "Only 1 minute left ⏳",
  milestoneFinal: "Final 10 seconds…",
  volumeTitle: "Please turn up your volume to 30–40%",
  volumeSubtitle: "You'll hear a number to complete a quick audio captcha.",
  volumeButton: "I'm ready",
  volumeHint: "Make sure your phone isn't on silent 🔔",
  captchaTitle: "Which number did you hear?",
  captchaSubtitle: "Listen carefully, then tap the matching number.",
  captchaWrong: "Not quite. Here's a new one, listen again 👂",
  revealCaption: "",
} satisfies Partial<SiteConfig>;

export const DEFAULT_CONFIG: SiteConfig = {
  ...DEFAULT_TEXTS,
  countdownSeconds: 5 * 60,
  revealImageUrl: null,
  revealAudioUrl: null,
  revealFit: "cover",
  revealLoop: false,
  revealFullscreen: true,
};

const CONFIG_KEYS = Object.keys(siteConfigSchema.shape) as (keyof SiteConfig)[];

/**
 * Turn whatever is stored into a valid config. Each field is checked on its
 * own, so one bad or missing value falls back to its default instead of
 * wiping the whole config (this also keeps old saves working after new
 * fields are added).
 */
export function normalizeConfig(raw: unknown): SiteConfig {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const result: Record<string, unknown> = { ...DEFAULT_CONFIG };
  for (const key of CONFIG_KEYS) {
    if (!(key in source)) continue;
    const parsed = siteConfigSchema.shape[key].safeParse(source[key]);
    if (parsed.success) result[key] = parsed.data;
  }
  return result as SiteConfig;
}

/** Human labels used in validation errors shown in the admin panel. */
export const FIELD_LABELS: Record<keyof SiteConfig, string> = {
  siteTitle: "Link preview title",
  siteDescription: "Link preview description",
  countdownSeconds: "Countdown duration",
  countdownBadge: "Top badge",
  countdownTitle: "Countdown title",
  countdownSubtitle: "Countdown subtitle",
  waitingMessages: "Waiting messages",
  milestoneHalf: "Halfway message",
  milestoneMinute: "One minute left message",
  milestoneFinal: "Final seconds message",
  volumeTitle: "Volume title",
  volumeSubtitle: "Volume subtitle",
  volumeButton: "Volume button",
  volumeHint: "Volume hint",
  captchaTitle: "Captcha title",
  captchaSubtitle: "Captcha subtitle",
  captchaWrong: "Wrong answer message",
  revealImageUrl: "Photo",
  revealAudioUrl: "Sound",
  revealCaption: "Caption",
  revealFit: "Photo fit",
  revealLoop: "Loop sound",
  revealFullscreen: "Fullscreen",
};

export function describeConfigError(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Some values are invalid.";
  const key = issue.path[0] as keyof SiteConfig | undefined;
  const label = key && key in FIELD_LABELS ? FIELD_LABELS[key] : "A field";
  return `${label}: ${issue.message}`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
