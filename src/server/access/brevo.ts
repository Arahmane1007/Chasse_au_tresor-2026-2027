const brevoEndpoint = "https://api.brevo.com/v3/smtp/email";

function parseUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function invitationEndpoint() {
  const override = process.env.BREVO_API_URL;
  if (!override) return brevoEndpoint;

  const url = parseUrl(override);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return null;
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  if (!isLoopback(url.hostname)) return null;
  return new URL("/v3/smtp/email", url);
}

export async function sendInvitationEmail(email: string, username: string, token: string) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const sender = process.env.BREVO_SENDER_EMAIL?.trim();
  const origin = process.env.APP_ORIGIN;
  if (!apiKey || !sender || !origin) return "rejected" as const;

  const endpoint = invitationEndpoint();
  const publicOrigin = parseUrl(origin);
  if (!endpoint || !publicOrigin || publicOrigin.username || publicOrigin.password
    || (publicOrigin.protocol !== "https:" && (publicOrigin.protocol !== "http:"
      || (process.env.NODE_ENV === "production" && !isLoopback(publicOrigin.hostname))))) {
    return "rejected" as const;
  }
  const link = new URL("/activation", publicOrigin);
  link.hash = token;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { email: sender, name: "La Piste du Bouki" },
      to: [{ email }],
      subject: "Active ton accès à La Piste du Bouki",
      textContent: [
        `Tu es invité à rejoindre le personnel de La Piste du Bouki (pseudo par défaut : ${username}).`,
        "Ouvre le lien suivant dans les 48 heures pour choisir ton pseudo si tu le souhaites et définir ton mot de passe. Tu pourras ensuite te connecter avec ton pseudo ou cette adresse e-mail.",
        link.href,
      ].join("\n\n"),
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  await response.body?.cancel().catch(() => undefined);
  if (response.status === 201) return "sent" as const;
  return response.status >= 400 && response.status < 500 ? "rejected" as const : "uncertain" as const;
}
