import type { RequestRow, RequestSource } from "@/lib/api/schemas/request";

export const SOURCES: { value: RequestSource; label: string }[] = [
  { value: "website", label: "Website form" },
  { value: "phone", label: "Phone" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "referral", label: "Referral" },
];
export const sourceLabel = (source: RequestSource) => SOURCES.find((item) => item.value === source)!.label;

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
export const formatMonth = (month: string) => monthYear.format(new Date(month));

/** "60 students · Fayoum · March" */
export const askedFor = ({ students, destination, month }: Pick<RequestRow, "students" | "destination" | "month">) => `${students} students · ${destination} · ${monthName.format(new Date(month))}`;

/** "3 days, 2 nights" */
export const tripLength = (days: number) => (days === 1 ? "1 day" : `${days} days, ${days === 2 ? "1 night" : `${days - 1} nights`}`);

export const QUOTE_STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Waiting for the school", tone: "neutral" },
  changes_requested: { label: "Changes asked", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  converted: { label: "Trip created", tone: "success" },
} as const;
