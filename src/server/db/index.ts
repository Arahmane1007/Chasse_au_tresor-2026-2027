import { drizzle } from "drizzle-orm/node-postgres";

function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL est nécessaire pour accéder au jeu.");
  return drizzle({ connection: { connectionString } });
}

const pool = globalThis as typeof globalThis & { pisteDb?: ReturnType<typeof connect> };

export function database() {
  return (pool.pisteDb ??= connect());
}
