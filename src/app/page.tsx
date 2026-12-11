import { isAuthenticated } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase-server";
import type { Idea } from "@/lib/types";
import LockScreen from "@/components/LockScreen";
import SparkApp from "@/components/SparkApp";

// Private App: immer pro Request rendern, nie prerendern/cachen.
export const dynamic = "force-dynamic";

async function loadIdeas(): Promise<{ ideas: Idea[]; error: string | null }> {
  try {
    const { data, error } = await getServiceClient()
      .from("ideas")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) return { ideas: [], error: error.message };
    return { ideas: (data ?? []) as Idea[], error: null };
  } catch (e) {
    return { ideas: [], error: e instanceof Error ? e.message : "Unbekannter Fehler" };
  }
}

const LOGIN_ERRORS: Record<string, string> = {
  failed: "Falsches Passwort",
  config: "APP_PASSWORD ist nicht konfiguriert.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ login?: string }> }) {
  if (!(await isAuthenticated())) {
    const { login } = await searchParams;
    return <LockScreen initialError={(login && LOGIN_ERRORS[login]) || null} />;
  }
  const { ideas, error } = await loadIdeas();
  return <SparkApp initialIdeas={ideas} initialError={error} />;
}
