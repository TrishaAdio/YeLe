import { Logo } from "./Logo";

export function SetupNotice() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-100/70 px-5 py-10">
      <div className="w-full max-w-md rounded-[2rem] border border-neutral-200 bg-white p-7 shadow-[0_40px_90px_-50px_rgba(0,0,0,0.45)]">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">One step left: set a password</h1>
        <p className="mt-2 text-sm text-neutral-600">
          The admin panel stays locked until the server has an <code className="rounded bg-neutral-100 px-1">ADMIN_PASSWORD</code>.
        </p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-neutral-700">
          <li>
            In Vercel, open the project → <strong>Settings</strong> → <strong>Environment Variables</strong>.
          </li>
          <li>
            Add <code className="rounded bg-neutral-100 px-1">ADMIN_PASSWORD</code> with a long password (12+ characters).
          </li>
          <li>
            Redeploy (<strong>Deployments</strong> → ⋯ → <strong>Redeploy</strong>) and reload this page.
          </li>
        </ol>
        <p className="mt-5 text-xs text-neutral-500">
          Running locally? Put <code className="rounded bg-neutral-100 px-1">ADMIN_PASSWORD=…</code> in{" "}
          <code className="rounded bg-neutral-100 px-1">.env.local</code> and restart <code>npm run dev</code>.
        </p>
      </div>
    </main>
  );
}
