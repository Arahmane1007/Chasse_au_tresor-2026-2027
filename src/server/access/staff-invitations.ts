import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { database } from "../db";
import { leaderAccounts, staffInvitations } from "../db/schema";
import { isId } from "../progress/edition";
import { sendInvitationEmail } from "./brevo";
import { hashPassword, normalizeUsername } from "./leaders";

const staffRoles = ["boss", "final_boss", "admin"] as const;
const emailPattern = /^[^\s@<>]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

type StaffRole = (typeof staffRoles)[number];
export type InvitationResult = { ok: boolean; message: string };

const deliveryError = "L’invitation n’a pas pu être envoyée. Réessaie depuis la liste du personnel.";
const activationError = "Le lien d’activation est invalide ou a expiré.";

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function listStaff() {
  return database().select({
    id: leaderAccounts.id,
    username: leaderAccounts.username,
    role: sql<StaffRole>`${leaderAccounts.role}`,
    email: staffInvitations.email,
    active: sql<boolean>`${leaderAccounts.passwordHash} IS NOT NULL`,
    deliveryStatus: staffInvitations.deliveryStatus,
    expiresAt: staffInvitations.expiresAt,
  }).from(leaderAccounts)
    .leftJoin(staffInvitations, eq(staffInvitations.accountId, leaderAccounts.id))
    .where(inArray(leaderAccounts.role, staffRoles))
    .orderBy(leaderAccounts.username);
}

export async function createStaffInvitation(form: FormData): Promise<InvitationResult> {
  const rawUsername = form.get("username");
  const username = typeof rawUsername === "string" ? normalizeUsername(rawUsername) : null;
  const rawEmail = form.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  const role = form.get("role");

  if (!username || email.length > 254 || !emailPattern.test(email) || (role !== "boss" && role !== "final_boss")) {
    return { ok: false, message: "Vérifie le pseudo, l’adresse e-mail et le rôle." };
  }

  try {
    const accountId = await database().transaction(async (tx) => {
      const [account] = await tx.insert(leaderAccounts).values({ username, role })
        .onConflictDoNothing({ target: leaderAccounts.username }).returning({ id: leaderAccounts.id });
      if (!account) return null;
      await tx.insert(staffInvitations).values({ accountId: account.id, email });
      return account.id;
    });
    if (!accountId) return { ok: false, message: "Ce pseudo est déjà utilisé." };
    return resendStaffInvitation(accountId);
  } catch {
    return { ok: false, message: "Impossible d’enregistrer l’invitation pour le moment. Réessaie." };
  }
}

export async function resendStaffInvitation(accountId: string): Promise<InvitationResult> {
  if (!isId(accountId)) return { ok: false, message: "Invitation introuvable." };

  try {
    const db = database();
    const token = randomBytes(32).toString("base64url");
    const tokenHash = tokenDigest(token);
    // L’envoi a 10 secondes pour répondre. Un bail d’une minute permet la reprise après une interruption.
    const invitation = await db.transaction(async (tx) => {
      const [previous] = await tx.select({
        tokenHash: staffInvitations.tokenHash, expiresAt: staffInvitations.expiresAt,
      }).from(staffInvitations).where(eq(staffInvitations.accountId, accountId)).for("update");
      if (!previous) return null;

      const [current] = await tx.update(staffInvitations).set({
        tokenHash,
        expiresAt: sql`clock_timestamp() + interval '48 hours'`,
        deliveryStatus: "sending",
        sendStartedAt: sql`clock_timestamp()`,
      }).from(leaderAccounts).where(and(
        eq(staffInvitations.accountId, accountId),
        eq(leaderAccounts.id, staffInvitations.accountId),
        isNull(leaderAccounts.passwordHash),
        inArray(leaderAccounts.role, staffRoles),
        isNull(staffInvitations.activatedAt),
        or(
          ne(staffInvitations.deliveryStatus, "sending"),
          isNull(staffInvitations.sendStartedAt),
          lte(staffInvitations.sendStartedAt, sql`clock_timestamp() - interval '1 minute'`),
        ),
      )).returning({ email: staffInvitations.email, username: leaderAccounts.username });
      return current ? { ...current, previous } : null;
    });
    if (!invitation) return { ok: false, message: "Cette invitation est indisponible ou déjà en cours d’envoi." };

    const delivery = await sendInvitationEmail(invitation.email, invitation.username, token).catch(() => "uncertain" as const);
    const sent = delivery === "sent";
    await db.update(staffInvitations).set({
      deliveryStatus: sent ? "sent" : "failed",
      sendStartedAt: null,
      ...(delivery === "rejected" ? invitation.previous : {}),
    })
      .where(and(eq(staffInvitations.accountId, accountId), eq(staffInvitations.tokenHash, tokenHash)));
    return sent ? { ok: true, message: "Invitation envoyée." } : { ok: false, message: deliveryError };
  } catch {
    return { ok: false, message: deliveryError };
  }
}

export async function activateStaffInvitation(form: FormData): Promise<InvitationResult> {
  const token = form.get("token");
  if (typeof token !== "string" || !tokenPattern.test(token)) return { ok: false, message: activationError };

  const password = form.get("password");
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 256) {
    return { ok: false, message: "Saisis un mot de passe d’au moins 12 caractères et de 256 octets maximum." };
  }
  if (password !== form.get("confirmation")) return { ok: false, message: "Les deux mots de passe doivent être identiques." };

  try {
    const db = database();
    const validInvitation = and(
      eq(staffInvitations.tokenHash, tokenDigest(token)),
      gt(staffInvitations.expiresAt, sql`clock_timestamp()`),
      isNull(staffInvitations.activatedAt),
    );
    const [candidate] = await db.select({ accountId: staffInvitations.accountId }).from(staffInvitations).where(validInvitation);
    if (!candidate) return { ok: false, message: activationError };

    const passwordHash = await hashPassword(password);
    const activated = await db.transaction(async (tx) => {
      const [invitation] = await tx.select({ accountId: staffInvitations.accountId }).from(staffInvitations)
        .where(validInvitation).for("update");
      if (!invitation) return false;

      const [account] = await tx.update(leaderAccounts)
        .set({ passwordHash, loginAttempts: 0, loginWindowEndsAt: sql`clock_timestamp()` })
        .where(and(
          eq(leaderAccounts.id, invitation.accountId),
          isNull(leaderAccounts.passwordHash),
          inArray(leaderAccounts.role, staffRoles),
        )).returning({ id: leaderAccounts.id });
      if (!account) return false;

      await tx.update(staffInvitations).set({
        tokenHash: null,
        expiresAt: null,
        activatedAt: sql`clock_timestamp()`,
        deliveryStatus: "sent",
        sendStartedAt: null,
      }).where(eq(staffInvitations.accountId, account.id));
      return true;
    });
    return activated ? { ok: true, message: "Compte activé" } : { ok: false, message: activationError };
  } catch {
    return { ok: false, message: "Impossible d’activer le compte pour le moment. Réessaie." };
  }
}
