import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { database } from "../db";
import { leaderAccounts, staffInvitations } from "../db/schema";
import { isId } from "../progress/edition";
import { sendInvitationEmail } from "./brevo";
import { hashPassword, normalizeEmail, normalizeUsername } from "./leaders";

const staffRoles = ["boss", "final_boss", "admin"] as const;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

type StaffRole = (typeof staffRoles)[number];
export type InvitationResult = { ok: boolean; message: string };

const deliveryError = "L’invitation n’a pas pu être envoyée. Réessaie depuis la liste du personnel.";
const activationError = "Le lien d’activation est invalide ou a expiré.";

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function buildFallbackUsername(email: string, suffix = "") {
  const local = email.split("@")[0] ?? "boss";
  const cleaned = local
    .normalize("NFKC")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{L}\p{N}_.-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  const base = cleaned.length >= 3 ? cleaned : `boss-${cleaned || "esp"}`;
  const maxBase = Math.max(3, 32 - suffix.length);
  return base.slice(0, maxBase) + suffix;
}

function isUniqueViolation(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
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
  const trimmedUsername = typeof rawUsername === "string" ? rawUsername.trim() : "";
  const explicitUsername = trimmedUsername ? normalizeUsername(trimmedUsername) : null;
  const rawEmail = form.get("email");
  const email = typeof rawEmail === "string" ? normalizeEmail(rawEmail) : null;
  const role = form.get("role");

  if ((trimmedUsername && !explicitUsername) || !email || (role !== "boss" && role !== "final_boss")) {
    return { ok: false, message: "Vérifie le pseudo (3 à 32 caractères), l’adresse e-mail et le rôle." };
  }

  try {
    const created = await database().transaction(async (tx): Promise<{ ok: false; message: string } | { ok: true; accountId: string }> => {
      const [existingEmail] = await tx.select({ accountId: staffInvitations.accountId })
        .from(staffInvitations)
        .where(sql`lower(${staffInvitations.email}) = ${email}`)
        .limit(1);
      if (existingEmail) return { ok: false, message: "Cette adresse e-mail est déjà utilisée par un membre du personnel." };

      let accountId: string | undefined;
      if (explicitUsername) {
        const [account] = await tx.insert(leaderAccounts).values({ username: explicitUsername, role })
          .onConflictDoNothing({ target: leaderAccounts.username }).returning({ id: leaderAccounts.id });
        if (!account) return { ok: false, message: "Ce pseudo est déjà utilisé." };
        accountId = account.id;
      } else {
        for (let attempt = 0; attempt < 6; attempt++) {
          const suffix = attempt === 0 ? "" : `-${randomBytes(2).toString("hex")}`;
          const candidate = normalizeUsername(buildFallbackUsername(email, suffix));
          if (!candidate) continue;
          const [account] = await tx.insert(leaderAccounts).values({ username: candidate, role })
            .onConflictDoNothing({ target: leaderAccounts.username }).returning({ id: leaderAccounts.id });
          if (account) {
            accountId = account.id;
            break;
          }
        }
      }
      if (!accountId) return { ok: false, message: "Impossible de générer un pseudo unique. Saisis un pseudo manuellement." };

      await tx.insert(staffInvitations).values({ accountId, email });
      return { ok: true, accountId };
    });
    if (!created.ok) return created;
    return resendStaffInvitation(created.accountId);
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

  const rawUsername = form.get("username");
  const trimmedUsername = typeof rawUsername === "string" ? rawUsername.trim() : "";
  const chosenUsername = trimmedUsername ? normalizeUsername(trimmedUsername) : null;
  if (trimmedUsername && !chosenUsername) {
    return { ok: false, message: "Choisis un pseudo de 3 à 32 caractères (lettres, chiffres, points, tirets ou _)." };
  }

  const password = form.get("password");
  if (typeof password !== "string" || password.length < 5 || Buffer.byteLength(password) > 256) {
    return { ok: false, message: "Saisis un mot de passe d’au moins 5 caractères et de 256 octets maximum." };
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
    const result = await db.transaction(async (tx) => {
      const [invitation] = await tx.select({ accountId: staffInvitations.accountId }).from(staffInvitations)
        .where(validInvitation).for("update");
      if (!invitation) return { status: "invalid" as const };

      if (chosenUsername) {
        const [taken] = await tx.select({ id: leaderAccounts.id }).from(leaderAccounts)
          .where(and(
            eq(leaderAccounts.username, chosenUsername),
            ne(leaderAccounts.id, invitation.accountId),
          ))
          .limit(1);
        if (taken) return { status: "username_taken" as const };
      }

      const [account] = await tx.update(leaderAccounts)
        .set({
          ...(chosenUsername ? { username: chosenUsername } : {}),
          passwordHash,
          loginAttempts: 0,
          loginWindowEndsAt: sql`clock_timestamp()`,
        })
        .where(and(
          eq(leaderAccounts.id, invitation.accountId),
          isNull(leaderAccounts.passwordHash),
          inArray(leaderAccounts.role, staffRoles),
        )).returning({ id: leaderAccounts.id, username: leaderAccounts.username });
      if (!account) return { status: "invalid" as const };

      await tx.update(staffInvitations).set({
        tokenHash: null,
        expiresAt: null,
        activatedAt: sql`clock_timestamp()`,
        deliveryStatus: "sent",
        sendStartedAt: null,
      }).where(eq(staffInvitations.accountId, account.id));
      return { status: "ok" as const, username: account.username };
    });

    if (result.status === "username_taken") {
      return { ok: false, message: "Ce pseudo est déjà utilisé. Choisis-en un autre." };
    }
    if (result.status !== "ok") return { ok: false, message: activationError };
    return {
      ok: true,
      message: `Compte activé ! Tu peux te connecter avec le pseudo « ${result.username} » ou ton adresse e-mail.`,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, message: "Ce pseudo est déjà utilisé. Choisis-en un autre." };
    }
    return { ok: false, message: "Impossible d’activer le compte pour le moment. Réessaie." };
  }
}
