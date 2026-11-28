import type { AuditRow } from "@/server/modules/audit/search";

type Change = { from: string; to: string } | null;

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replaceAll("_", " ");

const money = (value: unknown) => `$${Number(value).toFixed(2)}`;

function show(key: string, value: unknown) {
  if (value === undefined || value === null) return "none";
  if (key === "price") return money(value);
  if (key === "status" || key === "permission") return titleCase(String(value));
  if (key === "threshold") return `${value} left`;
  return String(value);
}

/** Turns stored old/new JSON into a readable before → after pair. */
export function changeOf(row: AuditRow): Change {
  const before = row.oldValue as Record<string, unknown> | null;
  const after = row.newValue as Record<string, unknown> | null;
  if (!before && !after) return null;

  const key = Object.keys(after ?? before ?? {})[0];
  if (row.event === "PERMISSION_GRANTED") return { from: "not granted", to: show(key, after?.[key]) };
  if (row.event === "PERMISSION_REVOKED") return { from: show(key, before?.[key]), to: "withdrawn" };
  return { from: show(key, before?.[key]), to: show(key, after?.[key]) };
}

/** The thing an entry is about: a product, an order, an employee or the address someone typed. */
export function subjectOf(row: AuditRow) {
  if (row.event === "ACCESS_DENIED") return row.details ? `tried ${titleCase(row.details)}` : null;
  return row.details;
}
