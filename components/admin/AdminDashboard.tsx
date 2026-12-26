"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { logout, saveSiteConfig } from "@/app/baap/actions";
import { useLeaveGuard } from "@/components/experience/hooks";
import {
  DEFAULT_TEXTS,
  describeConfigError,
  formatClock,
  siteConfigSchema,
  type SiteConfig,
} from "@/lib/config";
import type { StorageMode } from "@/lib/storage/types";
import { DurationField, MessagesField, Section, Segmented, TextField, Toggle } from "./fields";
import { GiftIcon, LinkIcon, ShieldIcon, SpeakerIcon, TimerIcon } from "./icons";
import { Logo } from "./Logo";
import { MediaField } from "./MediaField";


type Props = {
  initialConfig: SiteConfig;
  updatedAt: string | null;
  storageMode: StorageMode;
  loadError: string | null;
};

type Notice = { kind: "success" | "error"; text: string } | null;

const subscribeNothing = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

function sameConfig(a: SiteConfig, b: SiteConfig) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function AdminDashboard({ initialConfig, updatedAt, storageMode, loadError }: Props) {
  const [form, setForm] = useState(initialConfig);
  const [saved, setSaved] = useState(initialConfig);
  const [savedAt, setSavedAt] = useState(updatedAt);
  const [notice, setNotice] = useState<Notice>(null);
  // Bumped when the form is replaced wholesale so text areas reset too.
  const [revision, setRevision] = useState(0);
  const [saving, startSaving] = useTransition();
  const isClient = useIsClient();

  const dirty = !sameConfig(form, saved);
  useLeaveGuard(dirty);

  useEffect(() => {
    if (notice?.kind !== "success") return;
    const id = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const set = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const replaceForm = (next: SiteConfig) => {
    setForm(next);
    setRevision((r) => r + 1);
  };

  const save = () => {
    const parsed = siteConfigSchema.safeParse(form);
    if (!parsed.success) {
      setNotice({ kind: "error", text: describeConfigError(parsed.error) });
      return;
    }
    startSaving(async () => {
      const result = await saveSiteConfig(parsed.data);
      if (result.ok) {
        setSaved(result.config);
        replaceForm(result.config);
        setSavedAt(result.updatedAt);
        setNotice({ kind: "success", text: "Saved! Visitors get the new version right away." });
      } else {
        setNotice({ kind: "error", text: result.error });
      }
    });
  };

  return (
    <div className="min-h-dvh bg-neutral-100/70 pb-40">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="hidden leading-tight sm:block">
              <p className="text-sm font-semibold">Control room</p>
              <p className="text-xs text-neutral-500">Customise what visitors see</p>
            </div>
          </div>
          <nav className="flex items-center gap-1.5">
            <Link
              href="/baap/preview"
              target="_blank"
              prefetch={false}
              className="rounded-full bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              Preview
            </Link>
            <Link
              href="/"
              target="_blank"
              prefetch={false}
              className="hidden rounded-full px-3.5 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 sm:inline-flex"
            >
              Open site ↗
            </Link>
            <form action={logout}>
              <button type="submit" className="rounded-full px-3.5 py-2 text-sm font-semibold text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">
                Log out
              </button>
            </form>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 pt-6 sm:px-6">
        <StorageBanner mode={storageMode} />
        {loadError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Couldn&apos;t load the saved settings ({loadError}). Defaults are shown; saving will replace what&apos;s stored.
          </div>
        )}

        <FlowStrip seconds={form.countdownSeconds} />

        <Section icon={<GiftIcon />} title="The surprise" description="Shown full screen after the captcha is solved.">
          <div className="grid gap-5 sm:grid-cols-2">
            <MediaField kind="image" url={form.revealImageUrl} storageMode={storageMode} onChange={(url) => set("revealImageUrl", url)} />
            <MediaField kind="audio" url={form.revealAudioUrl} storageMode={storageMode} onChange={(url) => set("revealAudioUrl", url)} />
          </div>
          <Segmented
            label="Photo fit"
            value={form.revealFit}
            onChange={(value) => set("revealFit", value)}
            options={[
              { value: "cover", label: "Fill the screen", hint: "Edges may be cropped" },
              { value: "contain", label: "Show whole photo", hint: "Black bars if needed" },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle
              label="Loop the sound"
              description="Keeps playing until they leave"
              checked={form.revealLoop}
              onChange={(value) => set("revealLoop", value)}
            />
            <Toggle
              label="Go fullscreen"
              description="Hides the browser bars where supported"
              checked={form.revealFullscreen}
              onChange={(value) => set("revealFullscreen", value)}
            />
          </div>
          <TextField
            label="Caption on the photo (optional)"
            value={form.revealCaption}
            maxLength={200}
            placeholder="Happy birthday! 🎂"
            onChange={(value) => set("revealCaption", value)}
          />
        </Section>

        <Section icon={<TimerIcon />} title="Countdown" description="White screen, black text. Closing or reloading the page starts it over.">
          <DurationField seconds={form.countdownSeconds} onChange={(value) => set("countdownSeconds", value)} />
          <TextField label="Top badge" value={form.countdownBadge} maxLength={60} onChange={(value) => set("countdownBadge", value)} />
          <TextField
            required
            label="Title"
            value={form.countdownTitle}
            maxLength={120}
            onChange={(value) => set("countdownTitle", value)}
          />
          <TextField label="Subtitle" value={form.countdownSubtitle} maxLength={200} onChange={(value) => set("countdownSubtitle", value)} />
          <MessagesField key={`messages-${revision}`} value={form.waitingMessages} onChange={(value) => set("waitingMessages", value)} />
          <div className="grid gap-5 sm:grid-cols-3">
            <TextField label="At halfway" value={form.milestoneHalf} maxLength={80} onChange={(value) => set("milestoneHalf", value)} />
            <TextField label="1 minute left" value={form.milestoneMinute} maxLength={80} onChange={(value) => set("milestoneMinute", value)} />
            <TextField label="Last 10 seconds" value={form.milestoneFinal} maxLength={80} onChange={(value) => set("milestoneFinal", value)} />
          </div>
        </Section>

        <Section icon={<SpeakerIcon />} title="Volume screen" description="Shown with an animated volume slider when the countdown ends.">
          <TextField required label="Title" value={form.volumeTitle} maxLength={120} onChange={(value) => set("volumeTitle", value)} />
          <TextField label="Subtitle" value={form.volumeSubtitle} maxLength={200} onChange={(value) => set("volumeSubtitle", value)} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField required label="Button" value={form.volumeButton} maxLength={40} onChange={(value) => set("volumeButton", value)} />
            <TextField label="Small hint" value={form.volumeHint} maxLength={120} onChange={(value) => set("volumeHint", value)} />
          </div>
        </Section>

        <Section icon={<ShieldIcon />} title="Audio captcha" description="A voice says a random number from 1 to 10. Visitors pick it from 3 options.">
          <TextField required label="Title" value={form.captchaTitle} maxLength={120} onChange={(value) => set("captchaTitle", value)} />
          <TextField label="Subtitle" value={form.captchaSubtitle} maxLength={200} onChange={(value) => set("captchaSubtitle", value)} />
          <TextField label="Wrong answer message" value={form.captchaWrong} maxLength={120} onChange={(value) => set("captchaWrong", value)} />
        </Section>

        <Section icon={<LinkIcon />} title="Link preview" description="What WhatsApp, Instagram and the browser tab show.">
          <TextField required label="Title" value={form.siteTitle} maxLength={80} onChange={(value) => set("siteTitle", value)} />
          <TextField label="Description" value={form.siteDescription} maxLength={200} onChange={(value) => set("siteDescription", value)} />
        </Section>

        <div className="flex flex-col items-start justify-between gap-3 rounded-3xl border border-dashed border-neutral-300 px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-sm text-neutral-600">Want the original wording back? This keeps your photo, sound and timer.</p>
          <button
            type="button"
            onClick={() => replaceForm({ ...form, ...DEFAULT_TEXTS })}
            className="shrink-0 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:border-neutral-500"
          >
            Reset texts to default
          </button>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <AnimatePresence>
          {notice && (
            <motion.div
              key={notice.text}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              role={notice.kind === "error" ? "alert" : "status"}
              className={`mx-auto mb-2 flex max-w-3xl items-start justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ${
                notice.kind === "error" ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="opacity-80 hover:opacity-100" aria-label="Dismiss">
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white/95 px-4 py-3 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.35)] backdrop-blur-xl">
          <div className="min-w-0 text-sm">
            {dirty ? (
              <span className="flex items-center gap-2 font-medium text-amber-700">
                <span className="size-2 shrink-0 rounded-full bg-amber-500" /> Unsaved changes
              </span>
            ) : (
              <span className="flex items-center gap-2 text-neutral-500">
                <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
                <span className="truncate">
                  {savedAt && isClient ? `Saved ${new Date(savedAt).toLocaleString()}` : savedAt ? "Saved" : "Using the default settings"}
                </span>
              </span>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            {dirty && (
              <button
                type="button"
                onClick={() => replaceForm(saved)}
                disabled={saving}
                className="rounded-full px-4 py-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving || storageMode === "none"}
              className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:bg-neutral-300"
            >
              {saving && <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StorageBanner({ mode }: { mode: StorageMode }) {
  if (mode === "blob" || mode === "netlify") {
    return (
      <p className="flex items-center gap-2 text-xs font-medium text-neutral-500">
        <span className="size-2 rounded-full bg-emerald-500" /> {mode === "blob" ? "Vercel Blob" : "Netlify Blobs"} connected ·
        uploads and changes are live
      </p>
    );
  }
  if (mode === "local") {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Local mode.</strong> Settings and files are saved in the <code>.data</code> folder on this machine. On
        Vercel, connect a Blob store instead.
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-900">
      <p className="font-semibold">Storage isn&apos;t connected, so changes can&apos;t be saved yet.</p>
      <p className="mt-1">On Netlify this works automatically. On Vercel:</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>
          In Vercel, open your project → <strong>Storage</strong> → <strong>Create</strong> → <strong>Blob</strong>.
        </li>
        <li>
          Set access to <strong>Public</strong> and connect it to this project.
        </li>
        <li>Redeploy (Deployments → ⋯ → Redeploy), then reload this page.</li>
      </ol>
    </div>
  );
}

function FlowStrip({ seconds }: { seconds: number }) {
  const steps = [`${formatClock(seconds)} countdown`, "Volume check", "Audio captcha", "Your surprise"];
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-[13px] leading-tight">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-neutral-950 text-[11px] font-semibold text-white">
            {i + 1}
          </span>
          <span className="font-medium">{step}</span>
        </li>
      ))}
    </ol>
  );
}
