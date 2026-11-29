import Link from "next/link";
import { Wordmark } from "./wordmark";

export function Logo({ tone = "dark", href = "/" }: { tone?: "dark" | "light"; href?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center ${tone === "light" ? "text-chalk" : "text-ink"}`}>
      <Wordmark className="h-8 w-auto sm:h-9" />
    </Link>
  );
}
