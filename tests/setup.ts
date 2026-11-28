import { afterAll, beforeAll } from "vitest";
import { getConnection } from "@/server/db";
import { migrateDatabase } from "@/server/db/migrate";

// Every test file gets its own in-memory PGlite database with the real migrations applied.
beforeAll(async () => {
  await migrateDatabase();
});

// Closing it lets the worker process exit cleanly when Vitest recycles it.
afterAll(async () => {
  await getConnection().close();
});
