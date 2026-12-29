import { z } from "zod";
import { isoDate, isoDateTime, piastres } from "./common";

export const taskSchema = z.object({
  id: z.string(),
  title: z.string(),
  detail: z.string(),
  group: z.enum(["now", "today", "week"]),
  dueAt: isoDateTime,
  /** Decides the words: "Reply due in 12 min", "Overdue since Sat", or just the day. */
  due: z.enum(["reply", "overdue", "day"]),
  /** What the one button does. The server sends only actions this person may take. */
  action: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("reply"), requestId: z.string() }),
    z.object({ kind: z.literal("remind"), tripId: z.string() }),
    z.object({ kind: z.literal("review_documents") }),
    z.object({ kind: z.literal("review_cancellations") }),
    z.object({ kind: z.literal("open_request"), requestId: z.string() }),
    z.object({ kind: z.literal("open_trip"), tripId: z.string() }),
    z.object({ kind: z.literal("assign_manager"), tripId: z.string() }),
  ]),
  /** Some tasks end by themselves when the work is done. The others need a tick. */
  canComplete: z.boolean(),
});
export type Task = z.infer<typeof taskSchema>;

export const tasksSchema = z.object({
  /** Most urgent first. */
  open: z.array(taskSchema),
  doneToday: z.array(z.object({ id: z.string(), title: z.string(), by: z.string(), at: isoDateTime })),
});
export type Tasks = z.infer<typeof tasksSchema>;
export type TaskScope = "mine" | "everyone";

export const overviewSchema = z.object({
  updatedAt: isoDateTime,
  bookings: z.number().int(),
  collected: piastres,
  outstanding: piastres,
  needsAttention: z.number().int(),
  /** One entry per day or per week, with no gaps. */
  bucket: z.enum(["day", "week"]),
  bookingsOverTime: z.array(z.object({ date: isoDate, count: z.number().int() })),
  /** By the month an installment is due. */
  moneyByMonth: z.array(z.object({ month: isoDate, collected: piastres, outstanding: piastres })),
  statuses: z.object({ confirmed: z.number().int(), held: z.number().int(), cancelled: z.number().int(), expired: z.number().int() }),
});
export type Overview = z.infer<typeof overviewSchema>;
