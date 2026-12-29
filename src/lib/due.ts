import type { Task } from "@/lib/api/schemas/overview";
import { cairoDate, formatWeekday } from "@/lib/dates";

/** "Fri 12 Mar 2027" → "Fri 12 Mar" */
const shortDay = (date: string) => formatWeekday(date).split(" ").slice(0, 3).join(" ");

function minutesText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
}

export interface Due {
  text: string;
  /** No tone means plain text. */
  tone?: "danger" | "warning";
}

/** What a task says about time, and how loud it says it. */
export function describeDue(task: Pick<Task, "due" | "dueAt">, now: Date): Due {
  const minutes = Math.round((Date.parse(task.dueAt) - now.getTime()) / 60_000);
  const dueDay = cairoDate(new Date(task.dueAt));
  const today = cairoDate(now);
  if (task.due === "overdue") return { text: `Overdue since ${shortDay(dueDay)}`, tone: "danger" };
  if (task.due === "reply") {
    if (minutes < 0) return { text: `Reply ${minutesText(-minutes)} late`, tone: "danger" };
    return { text: `Reply due in ${minutesText(minutes)}`, tone: minutes < 60 ? "danger" : "warning" };
  }
  if (dueDay < today) return { text: `Late since ${shortDay(dueDay)}`, tone: "danger" };
  return { text: dueDay === today ? "Today" : shortDay(dueDay) };
}

export function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Africa/Cairo" }).format(now));
  return hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening";
}
