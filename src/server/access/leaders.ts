import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { and, eq, isNotNull, lt, lte, or, sql } from "drizzle-orm";
import { database } from "../db";
import { leaderAccounts, staffInvitations } from "../db/schema";

const usernamePattern = /^[\p{L}\p{N}_.-]{3,32}$/u;
const emailPattern = /^[^\s@<>]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
// Argon2id est le réglage par défaut de la bibliothèque.
const hashOptions = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
let dummyHash: Promise<string> | undefined;

export function normalizeUsername(value: string) {
  const username = value.trim().normalize("NFKC").toLocaleLowerCase("fr");
  return usernamePattern.test(username) ? username : null;
}

export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : null;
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

export function readLoginCredentials(form: FormData) {
  const rawIdentifier = form.get("pseudo");
  const password = form.get("password");
  if (typeof rawIdentifier !== "string" || typeof password !== "string" || Buffer.byteLength(password) > 256) {
    return null;
  }

  if (rawIdentifier.includes("@")) {
    const email = normalizeEmail(rawIdentifier);
    return email ? { identifier: email, kind: "email" as const, password } : null;
  }
  const username = normalizeUsername(rawIdentifier);
  return username ? { identifier: username, kind: "username" as const, password } : null;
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

async function verifyDummy(password: string) {
  // Laisser un coût de vérification comparable pour un identifiant inconnu ou temporairement limité.
  await verify(await (dummyHash ??= hash(randomBytes(32), hashOptions)), password);
}

export async function authenticateAccount(identifier: string, password: string) {
  const db = database();
  let targetCondition = eq(leaderAccounts.username, identifier);

  if (identifier.includes("@")) {
    const matches = await db
      .select({ id: leaderAccounts.id })
      .from(staffInvitations)
      .innerJoin(leaderAccounts, eq(leaderAccounts.id, staffInvitations.accountId))
      .where(and(
        sql`lower(${staffInvitations.email}) = ${identifier}`,
        isNotNull(leaderAccounts.passwordHash),
      ))
      .limit(2);
    if (matches.length !== 1) {
      await verifyDummy(password);
      return undefined;
    }
    targetCondition = eq(leaderAccounts.id, matches[0].id);
  }

  const now = new Date();
  const nextWindow = new Date(now.getTime() + 10 * 60_000).toISOString();
  const [leader] = await db
    .update(leaderAccounts)
    .set({
      loginAttempts: sql`CASE WHEN ${leaderAccounts.loginWindowEndsAt} <= ${now.toISOString()}::timestamptz THEN 1 ELSE ${leaderAccounts.loginAttempts} + 1 END`,
      loginWindowEndsAt: sql`CASE WHEN ${leaderAccounts.loginWindowEndsAt} <= ${now.toISOString()}::timestamptz THEN ${nextWindow}::timestamptz ELSE ${leaderAccounts.loginWindowEndsAt} END`,
    })
    .where(and(
      targetCondition,
      isNotNull(leaderAccounts.passwordHash),
      or(lte(leaderAccounts.loginWindowEndsAt, now), lt(leaderAccounts.loginAttempts, 8)),
    ))
    .returning({ id: leaderAccounts.id, passwordHash: leaderAccounts.passwordHash, role: leaderAccounts.role });

  if (!leader?.passwordHash) {
    await verifyDummy(password);
    return undefined;
  }
  if (!await verify(leader.passwordHash, password)) return undefined;

  await db.update(leaderAccounts).set({ loginAttempts: 0 }).where(eq(leaderAccounts.id, leader.id));
  return { id: leader.id, role: leader.role, passwordHash: leader.passwordHash };
}
