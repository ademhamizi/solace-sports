import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

export const inputClass =
  "block h-12 w-full rounded-xl border border-line bg-chalk px-4 text-[0.95rem] text-ink shadow-[inset_0_1px_0_rgb(0_0_0/0.03)] outline-none transition placeholder:text-fog hover:border-fog focus:border-ink focus:ring-4 focus:ring-lime/60 aria-invalid:border-danger aria-invalid:focus:ring-danger/15";

type FieldProps = {
  name: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  children?: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
} & Omit<ComponentProps<"input">, "children">;

/** A labelled input with its hint and error wired up for screen readers. */
export function Field({ name, label, error, hint, aside, children, className, ...input }: FieldProps) {
  const id = `field-${name}`;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const control = { id, "aria-invalid": error ? (true as const) : undefined, "aria-describedby": describedBy };

  return (
    <div className={cx("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {aside}
      </div>
      {children ? children(control) : <input name={name} className={inputClass} {...control} {...input} />}
      {hint && !error && (
        <div id={`${id}-hint`} className="text-xs text-mute">
          {hint}
        </div>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
