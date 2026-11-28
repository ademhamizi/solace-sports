import Link from "next/link";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

const variants = {
  lime: "bg-lime text-ink hover:bg-ink hover:text-lime",
  ink: "bg-ink text-chalk hover:bg-ink-3",
  outline: "border border-ink/80 text-ink hover:bg-ink hover:text-chalk",
  ghost: "text-ink hover:bg-ink/5",
  danger: "bg-danger text-white hover:bg-danger/90",
};

export type ButtonVariant = keyof typeof variants;

const base =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors duration-200 disabled:pointer-events-none disabled:opacity-60";

export function Button({
  variant = "lime",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button className={cx(base, variants[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "lime",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={cx(base, variants[variant], className)} {...props} />;
}
