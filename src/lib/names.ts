import "server-only";
import { getServiceClient } from "@/lib/supabase-server";
import type { Names, Role } from "@/lib/tasks";

export const NAME_MAX_LEN = 30;

/** Wer setzt welchen Namen: jede Rolle benennt die jeweils andere Person. */
export const NAME_KEY = {
  partner: "partner_calls_owner",
  owner: "owner_calls_partner",
} as const satisfies Record<Role, string>;

type NameKey = (typeof NAME_KEY)[Role];

function envNames(): Names {
  return {
    ownerName: process.env.OWNER_NAME?.trim() || "Ich",
    partnerName: process.env.PARTNER_NAME?.trim() || "Partnerin",
  };
}

/** Lädt die gespeicherten Spitznamen. `ok: false`, wenn die Tabelle fehlt/unerreichbar ist. */
async function loadSettings(): Promise<{ ok: boolean; values: Partial<Record<NameKey, string>> }> {
  try {
    const { data, error } = await getServiceClient()
      .from("app_settings")
      .select("key, value")
      .in("key", Object.values(NAME_KEY));
    if (error) return { ok: false, values: {} };
    const values: Partial<Record<NameKey, string>> = {};
    for (const row of data ?? []) {
      const v = typeof row.value === "string" ? row.value.trim() : "";
      if (v) values[row.key as NameKey] = v;
    }
    return { ok: true, values };
  } catch {
    return { ok: false, values: {} };
  }
}

/**
 * Namen aus Sicht von `viewer`:
 * - eigener Name: immer aus der Env (OWNER_NAME / PARTNER_NAME)
 * - Name der anderen Person: selbst gewählter Spitzname, sonst Env-Fallback
 */
export async function getNamesFor(viewer: Role): Promise<{ names: Names; needsOwnerNickname: boolean }> {
  const env = envNames();
  const { ok, values } = await loadSettings();
  if (viewer === "owner") {
    return { names: { ...env, partnerName: values.owner_calls_partner ?? env.partnerName }, needsOwnerNickname: false };
  }
  const nickname = values.partner_calls_owner;
  return {
    names: { ...env, ownerName: nickname ?? env.ownerName },
    // Nur fragen, wenn die Tabelle existiert – sonst könnte das Speichern ohnehin nicht klappen.
    needsOwnerNickname: ok && nickname === undefined,
  };
}

/** Speichert den Namen, den `setter` für die andere Person verwendet. */
export async function saveNameFor(setter: Role, value: string): Promise<{ error: string | null }> {
  const { error } = await getServiceClient()
    .from("app_settings")
    .upsert({ key: NAME_KEY[setter], value }, { onConflict: "key" });
  return { error: error?.message ?? null };
}

/** Env-Standardname der Person, die `setter` benennt (für „Standard behalten“). */
export function defaultNameFor(setter: Role): string {
  const env = envNames();
  return setter === "partner" ? env.ownerName : env.partnerName;
}

/** Trimmt und prüft einen Namen (1–30 Zeichen, keine Steuerzeichen). */
export function parseName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const v = input.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (v.length < 1 || [...v].length > NAME_MAX_LEN) return null;
  return v;
}
