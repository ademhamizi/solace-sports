import path from "node:path";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import { getConnection } from "./index";

const migrationsFolder = path.join(process.cwd(), "src/server/db/migrations");

export async function migrateDatabase() {
  const { db, driver } = getConnection();
  if (driver === "postgres") {
    await migratePostgres(db as unknown as PostgresJsDatabase, { migrationsFolder });
  } else {
    await migratePglite(db as unknown as PgliteDatabase, { migrationsFolder });
  }
}
