import { database } from "@/server/db";
import { editions } from "@/server/db/schema";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    await database().select({ finaleLocation: editions.finaleLocation }).from(editions).limit(0);
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
