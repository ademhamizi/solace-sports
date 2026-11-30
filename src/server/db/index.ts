import "server-only";
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/server/env";
import * as schema from "./schema";
import type { RoleCode } from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Transaction;

type Connection = { db: Database; driver: "postgres" | "pglite"; close: () => Promise<void> };

function connect(url: string): Connection {
  const options = { schema, casing: "snake_case" } as const;

  if (/^postgres(ql)?:\/\//.test(url)) {
    // Serverless hosts run many short-lived instances. A few connections each, closed when idle,
    // keep the total under the Supabase pooler limit. Its transaction mode needs prepare: false and
    // hangs on pipelined queries, so extra queries wait for a free connection (max_pipeline: 1).
    const client = postgres(url, { prepare: false, max: 5, max_pipeline: 1, idle_timeout: 20, connect_timeout: 10 });
    return {
      db: drizzlePostgres(client, options) as unknown as Database,
      driver: "postgres",
      close: () => client.end(),
    };
  }

  const dataDir = url.replace(/^pglite:\/\//, "");
  if (dataDir !== "memory") mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir === "memory" ? undefined : dataDir);
  return {
    db: drizzlePglite(client, options) as unknown as Database,
    driver: "pglite",
    close: () => client.close(),
  };
}

const cached = globalThis as unknown as { connection?: Connection };

/**
 * Connects on first use rather than on import, so `next build` workers that only load
 * page modules never open the database. Dev reloads reuse the same connection.
 */
export function getConnection() {
  cached.connection ??= connect(env.DATABASE_URL);
  return cached.connection;
}

export const db = new Proxy({} as Database, {
  get(_, property) {
    const real = getConnection().db;
    const value = Reflect.get(real, property);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export type Actor = { accountId: number; roleCode: RoleCode };

/**
 * Runs `work` in a transaction tagged with the acting account, so the
 * audit triggers can record who changed a price, a stock level or an order.
 */
export function withActor<T>(actor: Actor, work: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.actor_id', ${String(actor.accountId)}, true), set_config('app.actor_role', ${actor.roleCode}, true)`,
    );
    return work(tx);
  });
}
