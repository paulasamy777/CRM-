import "server-only";
import { desc, eq, gte, sql } from "drizzle-orm";
import type { ListParams } from "@/lib/api/list";
import type { Overview, Task, Tasks, TaskScope } from "@/lib/api/schemas/overview";
import type { NavCounts } from "@/lib/api/schemas/session";
import { addDays, cairoDate, daysBetween, fromCairoInput } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { bookingScope, isActive, loadBookings, unpaidOf, type LoadedBooking } from "./bookings";
import { db } from "./db";
import { notFound } from "./errors";
import { cairoDay } from "./list";
import { cancellations, doneTasks, requests, trips } from "./schema";
import { can, type Staff } from "./session";
import { tripScope } from "./trips";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);
const evening = (inDays = 0) => fromCairoInput(`${addDays(cairoDate(), inDays)}T20:00`);

/** An empty list means everybody has it. */
type OwnedTask = Task & { owners: string[] };

/** Tasks are worked out from the data, so finishing the work removes the task (DSH-20). */
async function buildTasks(staff: Staff, bookings: LoadedBooking[]): Promise<OwnedTask[]> {
  const tasks: OwnedTask[] = [];
  const add = (task: Omit<OwnedTask, "canComplete" | "owners">, owners: (string | null)[] = []) => tasks.push({ ...task, canComplete: false, owners: owners.includes(null) ? [] : (owners as string[]) });

  if (can(staff, "requests.manage")) {
    const open = await db().select().from(requests).where(sql`${requests.stage} in ('new', 'contacted', 'quoted')`).orderBy(requests.replyDueAt);
    for (const request of open.filter((item) => item.stage === "new").slice(0, 1)) {
      add({ id: `task-reply-${request.id}`, title: `Reply to ${request.schoolName}`, detail: `New trip request · ${request.students} students · ${request.destination}`, group: "now", dueAt: (request.replyDueAt ?? request.receivedAt).toISOString(), due: "reply", action: { kind: "reply", requestId: request.id } }, [request.ownerId]);
    }
    for (const request of open.filter((item) => item.quote?.status === "draft")) {
      add({ id: `task-quote-${request.id}`, title: `Send the quote to ${request.schoolName}`, detail: `Draft ready · ${request.students} students · ${request.destination}`, group: "week", dueAt: evening(2), due: "day", action: { kind: "open_request", requestId: request.id } }, [request.ownerId]);
    }
    for (const request of open.filter((item) => item.quote?.status === "changes_requested" || item.quote?.status === "approved")) {
      const isApproved = request.quote!.status === "approved";
      add({ id: `task-answer-${request.id}`, title: isApproved ? `Turn the quote of ${request.schoolName} into a trip` : `Change the quote of ${request.schoolName}`, detail: `${isApproved ? "Approved" : "They asked for changes"} · ${request.destination}`, group: "today", dueAt: evening(), due: "day", action: { kind: "open_request", requestId: request.id } }, [request.ownerId]);
    }
  }
  if (can(staff, "bookings.manage")) {
    const overdue = bookings.filter((booking) => booking.row.status === "confirmed" && unpaidOf(booking).at(0)?.status === "overdue");
    for (const [tripId, list] of Map.groupBy(overdue, (booking) => booking.trip.id)) {
      const items = list.map((booking) => unpaidOf(booking)[0]);
      const first = items.map((item) => item.dueDate).toSorted()[0];
      add({ id: `task-remind-${tripId}`, title: `Remind ${plural(list.length, "family", "families")} with an overdue installment`, detail: `${list[0].trip.name} · ${formatEgp(sum(items))} unpaid`, group: "now", dueAt: fromCairoInput(`${first}T12:00`), due: "overdue", action: { kind: "remind", tripId } }, [list[0].trip.managerId]);
    }
  }
  if (can(staff, "documents.review")) {
    const uploads = bookings.filter((booking) => booking.document.status === "submitted");
    const names = [...new Set(uploads.map((booking) => booking.trip.name))];
    if (uploads.length) add({ id: "task-documents", title: `Review ${plural(uploads.length, "ID upload")}`, detail: names.length > 1 ? `${names[0]} and ${plural(names.length - 1, "more trip")}` : names[0], group: "today", dueAt: evening(), due: "day", action: { kind: "review_documents" } }, uploads.map((booking) => booking.trip.reviewerId));
  }
  if (can(staff, "payments.view")) {
    const byId = new Map(bookings.map((booking) => [booking.row.id, booking]));
    const waiting = (await db().select({ bookingId: cancellations.bookingId }).from(cancellations).where(eq(cancellations.status, "requested"))).flatMap((item) => byId.get(item.bookingId) ?? []);
    if (waiting.length) add({ id: "task-cancellations", title: `Decide on ${plural(waiting.length, "cancellation request")}`, detail: [...new Set(waiting.map((booking) => booking.trip.name))].join(", "), group: "today", dueAt: evening(), due: "day", action: { kind: "review_cancellations" } });
  }
  if (can(staff, "trips.manage")) {
    const without = await db().select({ id: trips.id, name: trips.name }).from(trips).where(sql`${trips.managerId} is null and ${trips.status} <> 'archived' and ${trips.endDate} >= ${cairoDate()}`).orderBy(trips.startDate);
    for (const trip of without) add({ id: `task-manager-${trip.id}`, title: "Assign a trip manager", detail: `${trip.name} has no manager yet`, group: "week", dueAt: evening(3), due: "day", action: { kind: "assign_manager", tripId: trip.id } });
  }
  return tasks;
}

const mine = (staff: Staff) => loadBookings(db(), bookingScope(staff));

export async function getTasks(staff: Staff, scope: TaskScope): Promise<Tasks> {
  const tasks = await buildTasks(staff, await mine(staff));
  const done = await db().select().from(doneTasks).where(gte(cairoDay(doneTasks.at), cairoDate())).orderBy(desc(doneTasks.at));
  return {
    open: tasks.filter(({ owners }) => scope === "everyone" || !owners.length || owners.includes(staff.user.id)).map(({ owners: _owners, ...task }) => task),
    doneToday: done.map((task) => ({ ...task, at: task.at.toISOString() })),
  };
}

export async function completeTask(staff: Staff, id: string): Promise<void> {
  const task = (await buildTasks(staff, await mine(staff))).find((item) => item.id === id);
  if (!task?.canComplete) throw notFound("this task");
  await db().insert(doneTasks).values({ id, title: task.title, by: staff.user.name }).onConflictDoNothing();
}

/** Weeks start on Sunday. */
const weekOf = (date: string) => addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay());

/** Every number follows the date filter (DSH-23), except what waits for someone. */
export async function getOverview(staff: Staff, { from, to }: Pick<ListParams, "from" | "to">): Promise<Overview> {
  const all = await mine(staff);
  const within = (date: string) => (!from || date >= from) && (!to || date <= to);
  const day = (moment: Date) => cairoDate(moment);
  const booked = all.filter(({ row }) => within(day(row.createdAt)));
  const received = all.flatMap((booking) => booking.payments).filter((payment) => within(day(payment.receivedAt)));
  const due = all.filter(({ row }) => isActive(row)).flatMap((booking) => booking.installments.filter((item) => within(item.dueDate)));

  const today = cairoDate();
  const dates = booked.map(({ row }) => day(row.createdAt)).toSorted();
  const start = from ?? dates[0] ?? addDays(today, -29);
  const end = to && to < today ? to : today;
  const bucket = daysBetween(start, end) > 45 ? "week" : "day";
  const keyOf = (date: string) => (bucket === "week" ? weekOf(date) : date);
  const counts = Map.groupBy(dates, keyOf);
  const points: Overview["bookingsOverTime"] = [];
  for (let date = keyOf(start); date <= end; date = addDays(date, bucket === "week" ? 7 : 1)) points.push({ date, count: counts.get(date)?.length ?? 0 });

  const count = (status: string) => booked.filter(({ row }) => row.status === status).length;
  const months = Map.groupBy(due, (item) => `${item.dueDate.slice(0, 7)}-01`);
  return {
    updatedAt: new Date().toISOString(),
    bookings: booked.length,
    collected: sum(received),
    outstanding: sum(due.filter((item) => !item.paidAt)),
    needsAttention: (await buildTasks(staff, all)).length,
    bucket,
    bookingsOverTime: points,
    moneyByMonth: [...months].toSorted(([a], [b]) => a.localeCompare(b)).map(([month, items]) => ({ month, collected: sum(items.filter((item) => item.paidAt)), outstanding: sum(items.filter((item) => !item.paidAt)) })),
    statuses: { confirmed: count("confirmed"), held: count("held"), cancelled: count("cancelled"), expired: count("expired") },
  };
}

/** The numbers in the sidebar. Zero for what this person may not open. */
export async function navCounts(staff: Staff): Promise<NavCounts> {
  const waits = tripScope(staff);
  const [counts] = (
    await db().execute<{ requests: number; documents: number }>(sql`select
      (select count(*)::int from requests where stage = 'new') as requests,
      (select count(*)::int from documents join bookings on bookings.id = documents.booking_id join trips on trips.id = bookings.trip_id where documents.status = 'submitted' ${waits ? sql`and ${waits}` : sql``}) as documents`)
  ).rows;
  return { requests: can(staff, "requests.view") ? counts.requests : 0, documents: can(staff, "documents.review") ? counts.documents : 0 };
}
