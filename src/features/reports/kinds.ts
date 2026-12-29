import { REPORT_KINDS, type ReportKind } from "@/lib/api/schemas/report";
import { routes } from "@/lib/routes";

type Format = "egp" | "count";
export interface Figure {
  key: string;
  label: string;
  format: Format;
  /** Left out when the server leaves it out, because the person may not see it (RBAC-05). */
  optional?: boolean;
  /** The column cannot be added up, such as a rate. */
  noTotal?: boolean;
}

export interface ReportSpec {
  label: string;
  /** What is counted, and which date the filter looks at. */
  about: string;
  by: "month" | "trip" | "school" | "stage";
  first: string;
  totals: Figure[];
  columns: Figure[];
  /** Keys of the columns in the chart. One, or two of the same kind. */
  chart: { title: string; keys: string[] };
  href?: (id: string) => string;
}

const egp = (key: string, label: string, more: Partial<Figure> = {}): Figure => ({ key, label, format: "egp", ...more });
const count = (key: string, label: string, more: Partial<Figure> = {}): Figure => ({ key, label, format: "count", ...more });
const cardFees = egp("cardFees", "Card fees", { optional: true });

export const REPORTS: Record<ReportKind, ReportSpec> = {
  revenue: {
    label: "Revenue",
    about: "Money received and money given back, by the day it happened.",
    by: "month",
    first: "Month",
    totals: [egp("collected", "Collected"), egp("refunded", "Refunded"), egp("net", "Kept"), cardFees],
    columns: [count("payments", "Payments"), egp("collected", "Collected"), egp("refunded", "Refunded"), egp("net", "Kept"), cardFees],
    chart: { title: "Collected and refunded", keys: ["collected", "refunded"] },
  },
  installments: {
    label: "Installments",
    about: "Installments of bookings that still have a seat, by due date.",
    by: "month",
    first: "Month due",
    totals: [egp("due", "Due"), egp("paid", "Paid"), egp("outstanding", "Outstanding"), egp("overdue", "Of that, overdue")],
    columns: [count("installments", "Installments"), egp("due", "Due"), egp("paid", "Paid"), egp("outstanding", "Outstanding"), egp("overdue", "Of that, overdue")],
    chart: { title: "Paid and outstanding", keys: ["paid", "outstanding"] },
  },
  "late-fees": {
    label: "Late fees",
    about: "Fees on installments that were paid late or are still late, by due date.",
    by: "trip",
    first: "Trip",
    totals: [egp("charged", "Charged"), egp("collected", "Collected"), egp("waived", "Waived"), egp("outstanding", "Still unpaid")],
    columns: [count("installments", "Late installments"), egp("charged", "Charged"), egp("collected", "Collected"), egp("waived", "Waived"), egp("outstanding", "Still unpaid")],
    chart: { title: "Charged by trip", keys: ["charged"] },
    href: (id) => routes.trip(id, "payments"),
  },
  refunds: {
    label: "Refunds",
    about: "Refunds that were sent, by the day staff approved them.",
    by: "trip",
    first: "Trip",
    totals: [egp("refunded", "Refunded"), count("refunds", "Refunds"), count("cancelled", "Bookings cancelled")],
    columns: [count("cancelled", "Bookings cancelled"), count("refunds", "Refunds"), egp("refunded", "Refunded")],
    chart: { title: "Refunded by trip", keys: ["refunded"] },
    href: (id) => routes.trip(id),
  },
  discounts: {
    label: "Discounts",
    about: "Discounts on bookings that still have a seat, by the day they were booked.",
    by: "trip",
    first: "Trip",
    totals: [egp("discount", "Discounts given"), count("discounted", "Bookings with a discount"), count("bookings", "All bookings")],
    columns: [count("bookings", "Bookings"), count("discounted", "With a discount"), egp("discount", "Discounts given")],
    chart: { title: "Discounts by trip", keys: ["discount"] },
    href: (id) => routes.trip(id, "pricing"),
  },
  trips: {
    label: "By trip",
    about: "Bookings that still have a seat, by the day they were booked.",
    by: "trip",
    first: "Trip",
    totals: [count("bookings", "Bookings"), egp("value", "Worth"), egp("collected", "Collected"), egp("outstanding", "Outstanding")],
    columns: [count("bookings", "Bookings"), count("seats", "Seats on the trip"), egp("value", "Worth"), egp("collected", "Collected"), egp("outstanding", "Outstanding")],
    chart: { title: "Worth by trip", keys: ["value"] },
    href: (id) => routes.trip(id),
  },
  schools: {
    label: "By school",
    about: "Bookings that still have a seat, by the school of the traveller and the day they were booked.",
    by: "school",
    first: "School",
    totals: [count("bookings", "Bookings"), egp("value", "Worth"), egp("collected", "Collected"), egp("outstanding", "Outstanding")],
    columns: [count("bookings", "Bookings"), count("trips", "Trips", { noTotal: true }), egp("value", "Worth"), egp("collected", "Collected"), egp("outstanding", "Outstanding")],
    chart: { title: "Worth by school", keys: ["value"] },
    href: (id) => (id === "none" ? "" : routes.school(id)),
  },
  requests: {
    label: "Request conversion",
    about: "Trip requests by the day they came in, and how far each one got.",
    by: "stage",
    first: "Got as far as",
    totals: [count("received", "Received"), count("quoted", "Got a quote"), count("won", "Won"), count("lost", "Lost")],
    columns: [count("requests", "Requests", { noTotal: true }), count("students", "Students", { noTotal: true })],
    chart: { title: "From request to trip", keys: ["requests"] },
  },
};

export const REPORT_SECTIONS = REPORT_KINDS.map((key) => ({ key, label: REPORTS[key].label }));

/** "24%", or null when there is nothing to divide by. */
export const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : null);
