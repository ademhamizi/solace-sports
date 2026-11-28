import { beforeAll } from "vitest";
import { migrateDatabase } from "@/server/db/migrate";

// Every test file gets its own in-memory PGlite database with the real migrations applied.
beforeAll(async () => {
  await migrateDatabase();
});
