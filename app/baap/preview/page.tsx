import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Experience } from "@/components/experience/Experience";
import { isAdmin } from "@/lib/auth";
import { DEFAULT_CONFIG } from "@/lib/config";
import { readSiteConfigFresh } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Preview",
  robots: { index: false, follow: false },
};

const PREVIEW_SECONDS = 10;

export default function PreviewPage() {
  return (
    <Suspense fallback={null}>
      <Preview />
    </Suspense>
  );
}

/** The real experience with the saved settings and a 10-second countdown. */
async function Preview() {
  if (!(await isAdmin())) redirect("/baap");
  const { config } = await readSiteConfigFresh().catch(() => ({ config: DEFAULT_CONFIG }));
  return <Experience config={config} countdownSeconds={PREVIEW_SECONDS} preview />;
}
