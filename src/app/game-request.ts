export async function sendGameCommand(command: object) {
  const controller = new AbortController();
  const deadline = window.setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch("/api/jeu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(command),
      signal: controller.signal,
    });
    if (response.status >= 500) throw new Error("Confirmation indisponible");
    return { ok: response.ok, result: await response.json() };
  } finally {
    window.clearTimeout(deadline);
  }
}
