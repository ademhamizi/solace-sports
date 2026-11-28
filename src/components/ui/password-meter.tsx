import { Check } from "lucide-react";
import { cx } from "@/lib/cx";

/** Fills one lane per character until the password is long enough (FR-SYS-03). */
export function PasswordMeter({ length, min }: { length: number; min: number }) {
  const enough = length >= min;

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: min }, (_, i) => (
          <span
            key={i}
            className={cx(
              "h-1.5 flex-1 -skew-x-[24deg] rounded-[2px] transition-colors duration-300",
              i < length ? (enough ? "bg-ok" : "bg-lime") : "bg-line",
            )}
          />
        ))}
      </div>
      <p className={cx("flex items-center gap-1.5 text-xs", enough ? "font-medium text-ok" : "text-mute")}>
        {enough ? (
          <>
            <Check className="size-3.5" aria-hidden="true" /> Long enough. Longer is even better.
          </>
        ) : (
          `${Math.max(min - length, 0)} more character${min - length === 1 ? "" : "s"} to go. A short phrase works well.`
        )}
      </p>
    </div>
  );
}
