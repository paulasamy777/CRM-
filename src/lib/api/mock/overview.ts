import { addDays, daysBetween } from "../../dates";
import { formatEgp } from "../../money";
import type { AdminApi } from "../http";
import type { Task } from "../schemas/overview";
import { toBookingRow } from "./bookings";
import { db, tripOf } from "./db";
import { at, day, now } from "./db/clock";
import { isEmptyScenario, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

interface MockTask extends Task {
  /** null means nobody has it yet, so everybody sees it as theirs. */
  ownerId: string | null;
}

/** Tasks are worked out from the data, so finishing the work removes the task. */
function buildTasks(): MockTask[] {
  const { requests, bookings, cancellations, trips, tasksDone } = db();
  const { permissions } = currentMockStaff();
  const can = (key: (typeof permissions)[number]) => permissions.includes(key);
  const tasks: MockTask[] = [];

  if (can("requests.manage")) {
    const waiting = requests.filter((request) => request.stage === "new").toSorted((a, b) => (a.replyDueAt ?? "").localeCompare(b.replyDueAt ?? ""));
    for (const request of waiting.slice(0, 1)) {
      tasks.push({
        id: `task-reply-${request.id}`,
        title: `Reply to ${request.schoolName}`,
        detail: `New trip request · ${request.students} students · ${request.destination}`,
        group: "now",
        dueAt: request.replyDueAt!,
        due: "reply",
        action: { kind: "reply", requestId: request.id },
        canComplete: false,
        ownerId: request.ownerId,
      });
    }
    for (const request of requests.filter((item) => item.quote?.status === "draft")) {
      tasks.push({
        id: `task-quote-${request.id}`,
        title: `Send the quote to ${request.schoolName}`,
        detail: `Draft ready · ${request.students} students · ${request.destination}`,
        group: "week",
        dueAt: at(2),
        due: "day",
        action: { kind: "open_request", requestId: request.id },
        canComplete: false,
        ownerId: request.ownerId,
      });
    }
  }
  if (can("bookings.manage")) {
    for (const trip of trips) {
      const rows = bookings.filter((booking) => booking.tripId === trip.id).map(toBookingRow).filter((row) => row.installments.overdue);
      if (rows.length === 0) continue;
      const unpaid = rows.map((row) => bookings.find((booking) => booking.id === row.id)!.installments.find((item) => !item.paidAt)!);
      tasks.push({
        id: `task-remind-${trip.id}`,
        title: `Remind ${plural(rows.length, "family", "families")} with an overdue installment`,
        detail: `${trip.basics.name} · ${formatEgp(unpaid.reduce((sum, item) => sum + item.amount, 0))} unpaid`,
        group: "now",
        dueAt: `${unpaid[0].dueDate}T12:00:00+02:00`,
        due: "overdue",
        action: { kind: "remind", tripId: trip.id },
        canComplete: false,
        ownerId: "usr-mariam",
      });
    }
  }
  if (can("documents.review")) {
    const uploads = bookings.filter((booking) => booking.document.status === "submitted");
    const names = [...new Set(uploads.map((booking) => tripOf(booking).basics.name))];
    if (uploads.length) {
      tasks.push({
        id: "task-documents",
        title: `Review ${plural(uploads.length, "ID upload")}`,
        detail: names.length > 1 ? `${names[0]} and ${plural(names.length - 1, "more trip")}` : names[0],
        group: "today",
        dueAt: at(0, "20:00"),
        due: "day",
        action: { kind: "review_documents" },
        canComplete: false,
        ownerId: "usr-karim",
      });
    }
  }
  if (can("payments.view")) {
    const waiting = cancellations.filter((item) => item.status === "requested");
    if (waiting.length) {
      tasks.push({
        id: "task-cancellations",
        title: `Decide on ${plural(waiting.length, "cancellation request")}`,
        detail: [...new Set(waiting.map((item) => tripOf(bookings.find((booking) => booking.id === item.bookingId)!).basics.name))].join(", "),
        group: "today",
        dueAt: at(0, "20:00"),
        due: "day",
        action: { kind: "review_cancellations" },
        canComplete: false,
        ownerId: "usr-mariam",
      });
    }
  }
  tasks.push({
    id: "task-permit",
    title: "Confirm the camp permit",
    detail: "Fayoum Desert Escape · Lake Camp, Wadi El Rayan",
    group: "today",
    dueAt: at(0, "20:00"),
    due: "day",
    action: { kind: "open_trip", tripId: "trp-fayoum-desert-escape" },
    canComplete: true,
    ownerId: "usr-mariam",
  });
  if (can("trips.manage")) {
    for (const trip of trips.filter((item) => !item.basics.manager && item.status !== "archived")) {
      tasks.push({
        id: `task-manager-${trip.id}`,
        title: "Assign a trip manager",
        detail: `${trip.basics.name} has no manager yet`,
        group: "week",
        dueAt: at(3),
        due: "day",
        action: { kind: "assign_manager", tripId: trip.id },
        canComplete: false,
        ownerId: null,
      });
    }
  }
  return tasks.filter((task) => !tasksDone.some((done) => done.id === task.id));
}

/** Weeks start on Sunday. */
const weekOf = (date: string) => addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay());

export const overviewMock: AdminApi["overview"] = {
  tasks: (scope, signal) =>
    respond(
      () => {
        const me = currentMockStaff().user.id;
        const open = isEmptyScenario() ? [] : buildTasks().filter((task) => scope === "everyone" || !task.ownerId || task.ownerId === me);
        return { open: open.map(({ ownerId: _ownerId, ...task }) => task), doneToday: db().tasksDone };
      },
      { signal },
    ),
  completeTask: (id) =>
    respond(
      () => {
        const task = mustFind(buildTasks(), id, "this task");
        db().tasksDone.unshift({ id, title: task.title, by: currentMockStaff().user.name, at: now() });
        return undefined;
      },
      { write: true },
    ),
  get: ({ from, to }, signal) =>
    respond(
      () => {
        const { bookings, payments } = db();
        const within = (date: string) => (!from || date >= from) && (!to || date <= to);
        const booked = isEmptyScenario() ? [] : bookings.filter((booking) => within(booking.createdAt.slice(0, 10)));
        const received = isEmptyScenario() ? [] : payments.filter((payment) => within(payment.receivedAt.slice(0, 10)));
        const installments = isEmptyScenario()
          ? []
          : bookings.filter((booking) => booking.status === "confirmed" || booking.status === "held").flatMap((booking) => booking.installments.filter((item) => within(item.dueDate)));
        const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);

        const dates = booked.map((booking) => booking.createdAt.slice(0, 10)).toSorted();
        const start = from ?? dates[0] ?? day(-29);
        const end = to && to < day(0) ? to : day(0);
        const bucket = daysBetween(start, end) > 45 ? "week" : "day";
        const step = bucket === "week" ? 7 : 1;
        const keyOf = (date: string) => (bucket === "week" ? weekOf(date) : date);
        const points: { date: string; count: number }[] = [];
        for (let date = keyOf(start); date <= end; date = addDays(date, step)) points.push({ date, count: dates.filter((item) => keyOf(item) === date).length });

        const months = [...new Set(installments.map((item) => item.dueDate.slice(0, 7)))].toSorted();
        const count = (status: string) => booked.filter((booking) => booking.status === status).length;
        return {
          updatedAt: now(),
          bookings: booked.length,
          collected: sum(received),
          outstanding: sum(installments.filter((item) => !item.paidAt)),
          needsAttention: isEmptyScenario() ? 0 : buildTasks().length,
          bucket,
          bookingsOverTime: points,
          moneyByMonth: months.map((month) => {
            const due = installments.filter((item) => item.dueDate.startsWith(month));
            return { month: `${month}-01`, collected: sum(due.filter((item) => item.paidAt)), outstanding: sum(due.filter((item) => !item.paidAt)) };
          }),
          statuses: { confirmed: count("confirmed"), held: count("held"), cancelled: count("cancelled"), expired: count("expired") },
        };
      },
      { signal },
    ),
};

