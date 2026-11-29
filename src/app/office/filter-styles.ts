import { inputClass } from "@/components/ui/field";
import { cx } from "@/lib/cx";

export const filterFieldClass = "grid min-w-0 gap-1 text-sm font-medium";
export const filterControlClass = cx(
  inputClass,
  "min-w-0 text-start leading-normal [&::-webkit-date-and-time-value]:text-start",
);
