import { getSession } from "@/lib/auth";
import { getNamesFor } from "@/lib/names";
import { getServiceClient } from "@/lib/supabase-server";
import type { Idea, Task } from "@/lib/types";
import LockScreen from "@/components/LockScreen";
import AppShell from "@/components/AppShell";

// Private App: immer pro Request rendern, nie prerendern/cachen.
export const dynamic = "force-dynamic";

async function load<T>(table: "ideas" | "tasks"): Promise<{ rows: T[]; error: string | null }> {
  try {
    const { data, error } = await getServiceClient()
      .from(table)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) return { rows: [], error: error.message };
    return { rows: (data ?? []) as T[], error: null };
  } catch (e) {
    return { rows: [], error: e instanceof Error ? e.message : "Unbekannter Fehler" };
  }
}

const LOGIN_ERRORS: Record<string, string> = {
  failed: "Falsches Passwort",
  config: "APP_PASSWORD ist nicht konfiguriert.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ login?: string }> }) {
  const session = await getSession();
  if (!session) {
    const { login } = await searchParams;
    return <LockScreen initialError={(login && LOGIN_ERRORS[login]) || null} />;
  }
  const isOwner = session.role === "owner";
  const [tasks, ideas, nameInfo] = await Promise.all([
    load<Task>("tasks"),
    // Ideen werden für die Partnerin gar nicht erst geladen.
    isOwner ? load<Idea>("ideas") : Promise.resolve({ rows: [] as Idea[], error: null }),
    getNamesFor(session.role),
  ]);
  return (
    <AppShell
      role={session.role}
      names={nameInfo.names}
      needsOwnerNickname={nameInfo.needsOwnerNickname}
      initialTasks={tasks.rows}
      tasksError={tasks.error}
      initialIdeas={ideas.rows}
      ideasError={ideas.error}
    />
  );
}
