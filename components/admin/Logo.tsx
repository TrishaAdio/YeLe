export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid size-9 place-items-center rounded-xl bg-neutral-950 text-white">
        <svg viewBox="0 0 64 64" className="size-6" fill="none" aria-hidden>
          <circle cx="32" cy="32" r="19" stroke="#525252" strokeWidth="5" />
          <path d="M32 13a19 19 0 1 1-17.6 11.8" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          <path d="M32 22v10l6 4" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight">baap</span>
    </span>
  );
}
