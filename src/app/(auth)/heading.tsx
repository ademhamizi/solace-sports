import type { ReactNode } from "react";

export function AuthHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-8 animate-rise">
      <p className="eyebrow text-mute">{eyebrow}</p>
      <h1 className="display mt-3 text-4xl sm:text-5xl">{title}</h1>
      {children && <p className="mt-4 text-[0.95rem] leading-relaxed text-mute">{children}</p>}
    </header>
  );
}
