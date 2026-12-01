import { eq } from "drizzle-orm";
import { database } from "../db";
import { editions } from "../db/schema";

export type GameTransaction = Parameters<Parameters<ReturnType<typeof database>["transaction"]>[0]>[0];

export async function lockEdition(tx: GameTransaction, editionId: string, mode: "share" | "update" = "share") {
  const [edition] = await tx.select({ status: editions.status }).from(editions)
    .where(eq(editions.id, editionId)).for(mode);
  return edition?.status;
}

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function refused(status: number, error: string) {
  return { ok: false as const, status, error };
}
