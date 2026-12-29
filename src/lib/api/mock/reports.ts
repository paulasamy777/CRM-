import { cairoDate } from "../../dates";
import type { AdminApi } from "../http";
import type { Report } from "../schemas/report";
import { db, takesSeat, tripOf, type BookingRecord } from "./db";
import { now } from "./db/clock";
import { isEmptyScenario, respond } from "./runtime";
import { currentMockStaff } from "./session";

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
const paidOn = (booking: BookingRecord) => sum(booking.installments.filter((item) => item.paidAt));

export const reportsMock: AdminApi["reports"] = {
  get: (kind, { from, to }, signal) =>
    respond(
      () => {
        const within = (moment: string) => {
          const date = moment.length > 10 ? cairoDate(new Date(moment)) : moment;
          return !isEmptyScenario() && (!from || date >= from) && (!to || date <= to);
        };
        const { bookings, payments, cancellations, requests } = db();
        const seesFees = currentMockStaff().permissions.includes("finance.view");
        const seated = bookings.filter(takesSeat);
        const table = tally();
        const refunds = cancellations.filter((item) => item.refund && item.refund.amount > 0 && item.refund.failure === null && within(item.refund.at));
        const done = (sort: string): Report => ({ updatedAt: now(), ...table.result(sort) });

        switch (kind) {
          case "revenue": {
            for (const payment of payments.filter((item) => within(item.receivedAt)))
              table.add(monthOf(cairoDate(new Date(payment.receivedAt))), null, { payments: 1, collected: payment.amount, refunded: 0, net: payment.amount, ...(seesFees ? { cardFees: payment.cardFee } : {}) });
            for (const { refund } of refunds) table.add(monthOf(cairoDate(new Date(refund!.at))), null, { refunded: refund!.amount, net: -refund!.amount });
            return done("id");
          }
          case "installments": {
            for (const booking of seated)
              for (const item of booking.installments.filter(({ dueDate }) => within(dueDate))) {
                const paid = item.paidAt ? item.amount : 0;
                const left = item.amount - paid;
                table.add(monthOf(item.dueDate), null, { installments: 1, due: item.amount, paid, outstanding: left, overdue: booking.status === "confirmed" && item.dueDate < cairoDate() ? left : 0 });
              }
            return done("id");
          }
          case "late-fees": {
            for (const booking of seated)
              for (const item of booking.installments.filter(({ dueDate, lateFee, waived }) => within(dueDate) && (lateFee || waived))) {
                const waived = item.waived?.amount ?? 0;
                table.add(booking.tripId, tripOf(booking).basics.name, { installments: 1, charged: item.lateFee + waived, waived, collected: item.paidAt ? item.lateFee : 0, outstanding: item.paidAt ? 0 : item.lateFee });
              }
            return done("charged");
          }
          case "refunds": {
            const bookingOf = (id: string) => bookings.find((booking) => booking.id === id)!;
            for (const item of cancellations.filter(({ refund }) => refund && within(refund.at))) {
              const isSent = refunds.includes(item);
              const booking = bookingOf(item.bookingId);
              table.add(booking.tripId, tripOf(booking).basics.name, { cancelled: 1, refunds: isSent ? 1 : 0, refunded: isSent ? item.refund!.amount : 0 });
            }
            return done("refunded");
          }
          case "discounts": {
            for (const booking of seated.filter((item) => within(item.createdAt))) table.add(booking.tripId, tripOf(booking).basics.name, { bookings: 1, discounted: booking.discount ? 1 : 0, discount: booking.discount });
            return done("discount");
          }
          case "trips": {
            for (const booking of seated.filter((item) => within(item.createdAt))) {
              const [value, collected] = [sum(booking.installments), paidOn(booking)];
              table.add(booking.tripId, tripOf(booking).basics.name, { bookings: 1, value, collected, outstanding: value - collected });
            }
            const report = done("value");
            for (const row of report.rows) row.values.seats = db().trips.find((trip) => trip.id === row.id)!.visibility.seats;
            report.totals.seats = report.rows.reduce((total, row) => total + row.values.seats, 0);
            return report;
          }
          case "schools": {
            const trips = new Map<string, Set<string>>();
            for (const booking of seated.filter((item) => within(item.createdAt))) {
              const id = booking.traveller.schoolId ?? "none";
              const [value, collected] = [sum(booking.installments), paidOn(booking)];
              table.add(id, db().schools.find((school) => school.id === id)?.name ?? "No school given", { bookings: 1, value, collected, outstanding: value - collected });
              trips.set(id, (trips.get(id) ?? new Set()).add(booking.tripId));
            }
            const report = done("value");
            for (const row of report.rows) row.values.trips = trips.get(row.id)!.size;
            return report;
          }
          case "requests": {
            const came = requests.filter((item) => within(item.receivedAt));
            const quoted = came.filter((item) => item.quote?.sentAt || item.stage === "quoted" || item.stage === "won");
            const answered = came.filter((item) => item.stage !== "new" && (item.stage !== "lost" || item.history.some((entry) => entry.after === "Contacted") || quoted.includes(item)));
            const won = came.filter((item) => item.stage === "won");
            const steps = [["received", "Received", came], ["contacted", "Contacted", answered], ["quoted", "Got a quote", quoted], ["won", "Won", won]] as const;
            return {
              updatedAt: now(),
              totals: { received: came.length, quoted: quoted.length, won: won.length, lost: came.filter((item) => item.stage === "lost").length },
              rows: came.length ? steps.map(([id, name, list]) => ({ id, name, values: { requests: list.length, students: list.reduce((total, item) => total + item.students, 0) } })) : [],
            };
          }
        }
      },
      { signal },
    ),
};
