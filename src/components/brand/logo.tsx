import Link from "next/link";

/** Three slanted lane stripes, the SOLACE mark. */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-ink" />
      <path d="M9 24 15 8h3l-6 16zm6 0 6-16h3l-6 16z" className="fill-lime" />
      <path d="M3 24 9 8h3L6 24z" className="fill-lime/45" />
    </svg>
  );
}

export function Logo({ tone = "dark", href = "/" }: { tone?: "dark" | "light"; href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="SOLACE SPORTS home">
      <Mark />
      <span className={`flex flex-col leading-none ${tone === "light" ? "text-chalk" : "text-ink"}`}>
        <span className="text-lg font-extrabold tracking-tight [font-stretch:125%]">SOLACE</span>
        <span className="eyebrow mt-0.5 !text-[0.6rem] opacity-70">Sports</span>
      </span>
    </Link>
  );
}
