import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { and, eq, isNotNull, lt, lte, or, sql } from "drizzle-orm";
import { database } from "../db";
import { leaderAccounts } from "../db/schema";

const usernamePattern = /^[\p{L}\p{N}_.-]{3,32}$/u;
// Argon2id est le réglage par défaut de la bibliothèque.
const hashOptions = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
let dummyHash: Promise<string> | undefined;

export function normalizeUsername(value: string) {
  const username = value.trim().normalize("NFKC").toLocaleLowerCase("fr");
  return usernamePattern.test(username) ? username : null;
}

export function hashPassword(password: string) {
  return hash(password, hashOptions);
}

export function readCredentials(form: FormData) {
  const rawUsername = form.get("pseudo");
  const password = form.get("password");
  if (typeof rawUsername !== "string" || typeof password !== "string") return null;

  const username = normalizeUsername(rawUsername);
  if (!username || Buffer.byteLength(password) > 256) return null;
  return { username, password };
}

export async function registerLeader(username: string, password: string) {
  const passwordHash = await hashPassword(password);
  const [leader] = await database()
    .insert(leaderAccounts)
    .values({ username, passwordHash })
    .onConflictDoNothing({ target: leaderAccounts.username })
    .returning({ id: leaderAccounts.id });
  return leader?.id;
}

export async function authenticateAccount(username: string, password: string) {
  const db = database();
  const now = new Date();
  const nextWindow = new Date(now.getTime() + 10 * 60_000).toISOString();
  const [leader] = await db
    .update(leaderAccounts)
    .set({
      loginAttempts: sql`CASE WHEN ${leaderAccounts.loginWindowEndsAt} <= ${now.toISOString()}::timestamptz THEN 1 ELSE ${leaderAccounts.loginAttempts} + 1 END`,
      loginWindowEndsAt: sql`CASE WHEN ${leaderAccounts.loginWindowEndsAt} <= ${now.toISOString()}::timestamptz THEN ${nextWindow}::timestamptz ELSE ${leaderAccounts.loginWindowEndsAt} END`,
    })
    .where(and(
      eq(leaderAccounts.username, username),
      isNotNull(leaderAccounts.passwordHash),
      or(lte(leaderAccounts.loginWindowEndsAt, now), lt(leaderAccounts.loginAttempts, 8)),
    ))
    .returning({ id: leaderAccounts.id, passwordHash: leaderAccounts.passwordHash, role: leaderAccounts.role });

  if (!leader?.passwordHash) {
    // Laisser un coût de vérification comparable pour un pseudo inconnu ou temporairement limité.
    await verify(await (dummyHash ??= hash(randomBytes(32), hashOptions)), password);
    return undefined;
  }
  if (!await verify(leader.passwordHash, password)) return undefined;

  await db.update(leaderAccounts).set({ loginAttempts: 0 }).where(eq(leaderAccounts.id, leader.id));
  return { id: leader.id, role: leader.role, passwordHash: leader.passwordHash };
}
