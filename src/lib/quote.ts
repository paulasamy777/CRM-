import type { QuoteInput, RequestDetail } from "./api/schemas/request";
import type { Settings } from "./api/schemas/settings";
import { addDays, cairoDate } from "./dates";
import type { Piastres } from "./money";

const FIFTY_POUNDS = 5_000;

/** Splits a price in three, with the rounding on the last one so it always adds up. */
export function defaultInstallments(price: Piastres): QuoteInput["installments"] {
  const part = Math.floor(price / 3 / FIFTY_POUNDS) * FIFTY_POUNDS;
  return [
    { label: "Deposit", dueDate: null, amount: part },
    { label: "Installment 2", dueDate: addDays(cairoDate(), 30), amount: part },
    { label: "Installment 3", dueDate: addDays(cairoDate(), 60), amount: price - part * 2 },
  ];
}

/** A quote to start from, for a request that has none. */
export function suggestQuote({ estimate, budget, students, teachers, days, destination, pickup, extras }: Pick<RequestDetail, "estimate" | "budget" | "students" | "teachers" | "days" | "destination" | "pickup" | "extras">, planExtras: Settings["planExtras"]): QuoteInput {
  const range = estimate ?? budget ?? { min: 1_000_000, max: 1_200_000 };
  const price = Math.round((range.min + range.max) / 2 / 50_000) * 50_000;
  return {
    pricePerStudent: price,
    students,
    freeTeacherSeats: teachers,
    validUntil: addDays(cairoDate(), 14),
    installments: defaultInstallments(price),
    extras: planExtras.map((extra) => ({ ...extra, offered: extras.includes(extra.name) })),
    days: Array.from({ length: days }, (_, i) => ({
      id: `day-${i + 1}`,
      title: i === 0 ? `Drive to ${destination}` : i === days - 1 ? "Last morning and the drive home" : "A full day out",
      stops: i === 0 ? [pickup, "Lunch"] : ["Morning activity", "Lunch"],
      meals: ["lunch"],
      overnight: i === days - 1 ? null : `${destination} hotel`,
    })),
  };
}
