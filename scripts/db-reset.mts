import { rm } from "node:fs/promises";
import { env } from "@/server/env";

if (!env.DATABASE_URL.startsWith("pglite://")) {
  console.error("db:reset only clears the local PGlite database. Reset a hosted database from its dashboard.");
  process.exit(1);
}

await rm(env.DATABASE_URL.replace("pglite://", ""), { recursive: true, force: true });
console.log("Local database removed.");
