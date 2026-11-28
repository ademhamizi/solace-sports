import { count } from "drizzle-orm";
import { db } from "@/server/db";
import { account } from "@/server/db/schema";
import { seedDemo } from "./demo";
import { seedPhase3 } from "./phase3";

export type Dataset = "demo" | "phase3";

/** Loads one data set into an empty database. Does nothing if accounts already exist. */
export async function seedDatabase(dataset: Dataset = "demo") {
  const [{ total }] = await db.select({ total: count() }).from(account);
  if (total > 0) return { skipped: true };

  await (dataset === "phase3" ? seedPhase3() : seedDemo());
  return { skipped: false };
}
