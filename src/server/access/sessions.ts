import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { database } from "../db";
import { leaderAccounts, sessions } from "../db/schema";

const cookieName = "piste_session";
const sessionLifetime = 7 * 24 * 60 * 60;
const opaqueToken = /^[A-Za-z0-9_-]{43}$/;

export type PlayerPrincipal =
  | { role: "leader"; leaderId: string }
  | { role: "member"; teamId: string };

export type FinaleOfficial = { role: "final_boss" | "admin"; accountId: string };
export type Principal = PlayerPrincipal | { role: "boss"; bossId: string } | FinaleOfficial;

export function isFinaleOfficial(session: Principal | null): session is FinaleOfficial {
  return session?.role === "final_boss" || session?.role === "admin";
}

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getSession(): Promise<Principal | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !opaqueToken.test(token)) return null;

  const [session] = await database()
    .select({ leaderId: sessions.leaderId, teamId: sessions.teamId, accountRole: leaderAccounts.role })
    .from(sessions)
    .leftJoin(leaderAccounts, eq(leaderAccounts.id, sessions.leaderId))
    .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (session?.leaderId && session.accountRole === "boss") return { role: "boss", bossId: session.leaderId };
  if (session?.leaderId && (session.accountRole === "final_boss" || session.accountRole === "admin")) {
    return { role: session.accountRole, accountId: session.leaderId };
  }
  if (session?.leaderId) return { role: "leader", leaderId: session.leaderId };
  if (session?.teamId) return { role: "member", teamId: session.teamId };
  return null;
}

export async function startSession(principal: Principal) {
  const token = randomBytes(32).toString("base64url");
  const cookieStore = await cookies();
  await database().insert(sessions).values({
    tokenHash: digest(token),
    leaderId: principal.role === "leader" ? principal.leaderId
      : principal.role === "boss" ? principal.bossId
        : isFinaleOfficial(principal) ? principal.accountId : null,
    teamId: principal.role === "member" ? principal.teamId : null,
    expiresAt: new Date(Date.now() + sessionLifetime * 1000),
  });
  cookieStore.set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionLifetime,
  });
}

export async function endSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;
  if (token && opaqueToken.test(token)) {
    await database().delete(sessions).where(eq(sessions.tokenHash, digest(token)));
  }
  cookieStore.delete(cookieName);
}
