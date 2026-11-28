import { getConnection } from "@/server/db";
import { seedDatabase } from "@/server/db/seed";

const dataset = process.argv.includes("--phase3") ? "phase3" : "demo";
const { skipped } = await seedDatabase(dataset);
await getConnection().close();

console.log(
  skipped
    ? "Database already has accounts. Run npm run db:reset (or db:reset:phase3) to start over."
    : `Loaded the ${dataset === "phase3" ? "Phase III Appendix F test" : "demo"} data.`,
);
