import { getChannelName, getSession } from "@/lib/auth";
import { getNamesFor } from "@/lib/names";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return Response.json({ authenticated: false }, { status: 401 });
  }
  const channels: { tasks: string; ideas?: string } = { tasks: getChannelName("tasks") };
  // Der Ideen-Channel bleibt geheim vor der Partnerin.
  if (session.role === "owner") channels.ideas = getChannelName("ideas");
  const { names, needsOwnerNickname } = await getNamesFor(session.role);
  return Response.json(
    {
      authenticated: true,
      role: session.role,
      ...names,
      ...(session.role === "partner" ? { needsOwnerNickname } : {}),
      channels,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
