export const SETTINGS_SECTIONS = [
  { key: "general", label: "General" },
  { key: "payments", label: "Payments" },
  { key: "estimate-rules", label: "Estimate rules" },
  { key: "messages", label: "Messages" },
  { key: "documents", label: "Documents" },
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]["key"];

/** "7, 1" becomes [7, 1], biggest first. null when something is not a day from 1 to 90. */
export function parseDays(text: string): number[] | null {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  if (parts.some((part) => !/^\d{1,2}$/.test(part) || Number(part) < 1 || Number(part) > 90)) return null;
  return [...new Set(parts.map(Number))].sort((a, b) => b - a);
}

/** "7 days and 1 day before" */
export const describeDays = (days: readonly number[]) => (days.length ? `${new Intl.ListFormat("en-GB").format(days.map((day) => (day === 1 ? "1 day" : `${day} days`)))} before` : "");
