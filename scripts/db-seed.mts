import { getConnection } from "@/server/db";
import { seedDatabase } from "@/server/db/seed";

const { skipped } = await seedDatabase();
await getConnection().close();

console.log(skipped ? "Database already has accounts. Run npm run db:reset to start over." : "Seed data loaded.");
