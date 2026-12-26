import { Logo } from "./Logo";

export function SetupNotice() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-100/70 px-5 py-10">
      <div className="w-full max-w-md rounded-[2rem] border border-neutral-200 bg-white p-7 shadow-[0_40px_90px_-50px_rgba(0,0,0,0.45)]">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">One step left: set a password</h1>
        <p className="mt-2 text-sm text-neutral-600">
          The admin panel stays locked until the server has an <code className="rounded bg-neutral-100 px-1">ADMIN_PASSWORD</code>{" "}
          environment variable (12+ characters).
        </p>

        <p className="mt-5 text-sm font-semibold text-neutral-900">On Vercel</p>
        <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-sm text-neutral-700">
          <li>
            Open the project → <strong>Settings</strong> → <strong>Environment Variables</strong> and add{" "}
            <code className="rounded bg-neutral-100 px-1">ADMIN_PASSWORD</code>.
          </li>
          <li>
            <strong>Deployments</strong> → ⋯ → <strong>Redeploy</strong>, then reload this page.
          </li>
        </ol>

        <p className="mt-4 text-sm font-semibold text-neutral-900">On Netlify</p>
        <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-sm text-neutral-700">
          <li>
            Open the project → <strong>Project configuration</strong> → <strong>Environment variables</strong> and add{" "}
            <code className="rounded bg-neutral-100 px-1">ADMIN_PASSWORD</code>.
          </li>
          <li>
            <strong>Deploys</strong> → <strong>Trigger deploy</strong> → <strong>Deploy project</strong>, then reload this page.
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
