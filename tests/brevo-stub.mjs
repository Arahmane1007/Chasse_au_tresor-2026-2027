import { createServer } from "node:http";

const messages = [];
const simulatedFailures = new Set();
const sentBefore = new Set();

function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
}

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  if (request.method === "GET" && url.pathname === "/health") {
    return json(response, 200, { ok: true });
  }
  if (request.method === "GET" && url.pathname === "/messages") {
    const recipient = url.searchParams.get("to");
    return json(response, 200, recipient === null ? messages : messages.filter(({ to }) => (
      to.some(({ email }) => email === recipient)
    )));
  }
  if (request.method !== "POST" || url.pathname !== "/v3/smtp/email") {
    return json(response, 404, { error: "Route inconnue" });
  }

  try {
    let body = "";
    request.setEncoding("utf8");
    for await (const chunk of request) body += chunk;
    const { to, sender, subject, textContent } = JSON.parse(body);
    if (!Array.isArray(to) || !to.length || to.some((recipient) => typeof recipient?.email !== "string")
      || typeof sender?.email !== "string" || typeof subject !== "string" || typeof textContent !== "string") {
      return json(response, 400, { error: "Message invalide" });
    }

    const { email } = to[0];
    if (email.startsWith("echec-") && !simulatedFailures.has(email)) {
      simulatedFailures.add(email);
      return json(response, 500, { error: "Échec simulé" });
    }
    if (email.startsWith("rejet-") && sentBefore.has(email) && !simulatedFailures.has(email)) {
      simulatedFailures.add(email);
      return json(response, 400, { error: "Rejet simulé" });
    }

    messages.push({ to, sender, subject, textContent });
    sentBefore.add(email);
    return json(response, 201, { messageId: `<test-${messages.length}@brevo.invalid>` });
  } catch {
    return json(response, 400, { error: "Message invalide" });
  }
}).listen(3220, "127.0.0.1");
