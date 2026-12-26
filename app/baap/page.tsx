import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { LoginForm } from "@/components/admin/LoginForm";
import { SetupNotice } from "@/components/admin/SetupNotice";
import { isAdmin, isAdminPasswordSet } from "@/lib/auth";
import { DEFAULT_CONFIG } from "@/lib/config";
import { readSiteConfigFresh } from "@/lib/site-config";
import { getStorageMode } from "@/lib/storage/mode";

export const metadata: Metadata = {
  title: "baap · control room",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminGate />
    </Suspense>
  );
}

async function AdminGate() {
  // Reading the session cookie makes this part render per request.
  const signedIn = await isAdmin();
  if (!isAdminPasswordSet()) return <SetupNotice />;
  if (!signedIn) return <LoginForm />;

  let loaded: { config: typeof DEFAULT_CONFIG; updatedAt: string | null } = { config: DEFAULT_CONFIG, updatedAt: null };
  let loadError: string | null = null;
  try {
    loaded = await readSiteConfigFresh();
  } catch (error) {
    console.error("[admin] Could not read settings", error);
    loadError = error instanceof Error ? error.message : "unknown error";
  }

  return (
    <AdminDashboard
      initialConfig={loaded.config}
      updatedAt={loaded.updatedAt}
      storageMode={getStorageMode()}
      loadError={loadError}
    />
  );
}

function AdminLoading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-100/70">
      <span className="size-8 animate-spin rounded-full border-[3px] border-neutral-300 border-t-neutral-950" aria-label="Loading" />
    </main>
  );
}
