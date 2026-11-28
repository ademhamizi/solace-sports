import { getConnection } from "@/server/db";
import { migrateDatabase } from "@/server/db/migrate";

await migrateDatabase();
await getConnection().close();
console.log("Database is up to date.");
