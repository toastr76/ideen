import { requireSession } from "@/lib/auth";
import { defaultNameFor, getNamesFor, NAME_MAX_LEN, parseName, saveNameFor } from "@/lib/names";

export const dynamic = "force-dynamic";

/**
 * Body:
 * - Partnerin: `{ ownerName: string }` → 'partner_calls_owner'
 * - Owner:     `{ partnerName: string }` → 'owner_calls_partner'
 * - Beide:     `{ useDefault: true }` → speichert den Env-Standardnamen
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const role = auth.session.role;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return Response.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const field = role === "partner" ? "ownerName" : "partnerName";
  const forbiddenField = role === "partner" ? "partnerName" : "ownerName";
  if (forbiddenField in body) {
    return Response.json({ error: "Diesen Namen darfst du nicht ändern" }, { status: 403 });
  }

  const value = body.useDefault === true ? defaultNameFor(role) : parseName(body[field]);
  if (!value) {
    return Response.json({ error: `Name muss 1–${NAME_MAX_LEN} Zeichen lang sein` }, { status: 400 });
  }

  const { error } = await saveNameFor(role, value);
  if (error) return Response.json({ error }, { status: 500 });

  const { names } = await getNamesFor(role);
  return Response.json({ ...names, needsOwnerNickname: false }, { headers: { "Cache-Control": "no-store" } });
}
