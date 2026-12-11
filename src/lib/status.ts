export const STATUSES = ["red", "orange", "blue", "green", "purple"] as const;
export type Status = (typeof STATUSES)[number];

/** Apple Dark-Mode Systemfarben (macOS Finder-Tags). */
export const STATUS_META: Record<Status, { color: string; label: string; emoji: string }> = {
  red: { color: "#FF453A", label: "Wichtig", emoji: "🔴" },
  orange: { color: "#FF9F0A", label: "In Arbeit", emoji: "🟠" },
  blue: { color: "#0A84FF", label: "Roh-Idee", emoji: "🔵" },
  green: { color: "#30D158", label: "Bereit", emoji: "🟢" },
  purple: { color: "#BF5AF2", label: "Inspiration", emoji: "🟣" },
};

export function isStatus(v: unknown): v is Status {
  return typeof v === "string" && (STATUSES as readonly string[]).includes(v);
}
