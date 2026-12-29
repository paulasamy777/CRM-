import "server-only";
import { and, eq } from "drizzle-orm";
import type { ListParams } from "@/lib/api/list";
import type { Report, ReportKind } from "@/lib/api/schemas/report";
import { cairoDate } from "@/lib/dates";
import { bookingScope, isActive, loadBookings } from "./bookings";
import { db } from "./db";
import { auditLog, cancellations, requests } from "./schema";
import { can, type Staff } from "./session";

type Values = Record<string, number>;

/** Adds numbers up per row, and all together. */
function tally() {
  const rows = new Map<string, { name: string | null; values: Values }>();
  const totals: Values = {};
  return {
    add(id: string, name: string | null, values: Values) {
      const row = rows.get(id) ?? { name, values: {} };
      rows.set(id, row);
      for (const [key, value] of Object.entries(values)) {
        row.values[key] = (row.values[key] ?? 0) + value;
        totals[key] = (totals[key] ?? 0) + value;
      }
    },
    result(sort: "id" | string): Omit<Report, "updatedAt"> {
      const list = [...rows].map(([id, row]) => ({ id, ...row }));
      return { totals, rows: list.toSorted((a, b) => (sort === "id" ? a.id.localeCompare(b.id) : (b.values[sort] ?? 0) - (a.values[sort] ?? 0) || (a.name ?? "").localeCompare(b.name ?? ""))) };
    },
  };
}

const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
const sum = (items: readonly { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);

/** Money that really went back. */
export const isSent = ({ refund }: { refund: (typeof cancellations.$inferSelect)["refund"] }) => refund !== null && refund.amount > 0 && refund.failure === null;

/** DSH-120: live numbers for the days of the date filter. */
export async function getReport(staff: Staff, kind: ReportKind, { from, to }: Pick<ListParams, "from" | "to">): Promise<Report> {
  const within = (moment: Date | string) => {
    const date = typeof moment === "string" && moment.length === 10 ? moment : cairoDate(new Date(moment));
    return (!from || date >= from) && (!to || date <= to);
  };
  const updatedAt = new Date().toISOString();
  const table = tally();
  const done = (sort: string): Report => ({ updatedAt, ...table.result(sort) });
  if (kind === "requests") return requestReport(updatedAt, within);

  const all = await loadBookings(db(), bookingScope(staff));
  const seated = all.filter(({ row }) => isActive(row));
  const byId = new Map(all.map((booking) => [booking.row.id, booking]));
  const decided = kind === "refunds" || kind === "revenue" ? (await db().select().from(cancellations)).filter((item) => item.refund && byId.has(item.bookingId) && within(item.refund.at)) : [];

  switch (kind) {
    case "revenue": {
      const seesFees = can(staff, "finance.view");
      for (const payment of all.flatMap((booking) => booking.payments).filter((item) => within(item.receivedAt)))
        table.add(monthOf(cairoDate(payment.receivedAt)), null, { payments: 1, collected: payment.amount, refunded: 0, net: payment.amount, ...(seesFees ? { cardFees: payment.cardFee } : {}) });
      for (const { refund } of decided.filter(isSent)) table.add(monthOf(cairoDate(new Date(refund!.at))), null, { refunded: refund!.amount, net: -refund!.amount });
      return done("id");
    }
    case "installments": {
      for (const { row, installments } of seated)
        for (const item of installments.filter(({ dueDate }) => within(dueDate))) {
          const paid = item.paidAt ? item.amount : 0;
          const left = item.amount - paid;
          table.add(monthOf(item.dueDate), null, { installments: 1, due: item.amount, paid, outstanding: left, overdue: row.status === "confirmed" && item.dueDate < cairoDate() ? left : 0 });
        }
      return done("id");
    }
    case "late-fees": {
      for (const { trip, installments } of seated)
        for (const item of installments.filter(({ dueDate, lateFee, waived }) => within(dueDate) && (lateFee || waived))) {
          const waived = item.waived?.amount ?? 0;
          table.add(trip.id, trip.name, { installments: 1, charged: item.lateFee + waived, waived, collected: item.paidAt ? item.lateFee : 0, outstanding: item.paidAt ? 0 : item.lateFee });
        }
      return done("charged");
    }
    case "refunds": {
      for (const item of decided) {
        const { trip } = byId.get(item.bookingId)!;
        table.add(trip.id, trip.name, { cancelled: 1, refunds: isSent(item) ? 1 : 0, refunded: isSent(item) ? item.refund!.amount : 0 });
      }
      return done("refunded");
    }
    case "discounts": {
      for (const { row, trip } of seated.filter((booking) => within(booking.row.createdAt))) table.add(trip.id, trip.name, { bookings: 1, discounted: row.discount ? 1 : 0, discount: row.discount });
      return done("discount");
    }
    case "trips": {
      const seats = new Map(seated.map(({ trip }) => [trip.id, trip.seats]));
      for (const { trip, installments } of seated.filter((booking) => within(booking.row.createdAt))) {
        const [value, collected] = [sum(installments), sum(installments.filter((item) => item.paidAt))];
        table.add(trip.id, trip.name, { bookings: 1, value, collected, outstanding: value - collected });
      }
      const report = done("value");
      for (const row of report.rows) row.values.seats = seats.get(row.id)!;
      report.totals.seats = report.rows.reduce((total, row) => total + row.values.seats, 0);
      return report;
    }
    case "schools": {
      const tripsOf = new Map<string, Set<string>>();
      for (const { row, trip, schoolName, installments } of seated.filter((booking) => within(booking.row.createdAt))) {
        const id = row.schoolId ?? "none";
        const [value, collected] = [sum(installments), sum(installments.filter((item) => item.paidAt))];
        table.add(id, schoolName ?? "No school given", { bookings: 1, value, collected, outstanding: value - collected });
        tripsOf.set(id, (tripsOf.get(id) ?? new Set()).add(trip.id));
      }
      const report = done("value");
      for (const row of report.rows) row.values.trips = tripsOf.get(row.id)!.size;
      return report;
    }
  }
}

/** How many requests get to each step. A lost one counts for the steps it reached. */
async function requestReport(updatedAt: string, within: (moment: Date) => boolean): Promise<Report> {
  const came = (await db().select().from(requests)).filter((item) => within(item.receivedAt));
  const contacted = new Set((await db().selectDistinct({ id: auditLog.recordId }).from(auditLog).where(and(eq(auditLog.area, "request"), eq(auditLog.after, "Contacted")))).map((row) => row.id));
  const quoted = came.filter((item) => item.quote?.sentAt || item.stage === "quoted" || item.stage === "won");
  const answered = came.filter((item) => item.stage !== "new" && (item.stage !== "lost" || contacted.has(item.id) || quoted.includes(item)));
  const won = came.filter((item) => item.stage === "won");
  const steps = [["received", "Received", came], ["contacted", "Contacted", answered], ["quoted", "Got a quote", quoted], ["won", "Won", won]] as const;
  return {
    updatedAt,
    totals: { received: came.length, quoted: quoted.length, won: won.length, lost: came.filter((item) => item.stage === "lost").length },
    rows: came.length ? steps.map(([id, name, list]) => ({ id, name, values: { requests: list.length, students: list.reduce((total, item) => total + item.students, 0) } })) : [],
  };
}
