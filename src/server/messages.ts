import "server-only";
import { eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { defaultTemplates } from "@/lib/defaults";
import { fillTemplate } from "@/lib/template";
import type { Executor } from "./db";
import { newId } from "./ids";
import { sendMail } from "./mail";
import { jobs, messages, templates } from "./schema";
import { sendWhatsApp } from "./whatsapp";

export const TEMPLATES = new Map(defaultTemplates().map((template) => [template.id, template]));

interface Message {
  templateId: string;
  /** The email or the phone of the template's channel. */
  to: string;
  fields: Record<string, string>;
  bookingId?: string;
  /** What the booking page calls it. The name of the template unless given. */
  name?: string;
  /** The same key never goes out twice. */
  onceKey?: string;
}

/** The words staff wrote in Settings, with the fields filled in. */
export async function fillMessage(tx: Executor, templateId: string, fields: Record<string, string>): Promise<{ subject: string | null; body: string }> {
  const [stored] = await tx.select().from(templates).where(eq(templates.id, templateId));
  const { subject, body } = stored ?? TEMPLATES.get(templateId)!;
  const values = Object.entries(fields).map(([key, sample]) => ({ key, label: key, sample }));
  return { subject: subject && fillTemplate(subject, values), body: fillTemplate(body, values) };
}

/** Writes the message down and sends it right after the change is saved (MSG-04). */
export async function queueMessage(tx: Executor, { templateId, to, fields, bookingId, name, onceKey }: Message): Promise<string | null> {
  const template = TEMPLATES.get(templateId)!;
  const { subject, body } = await fillMessage(tx, templateId, fields);
  const [message] = await tx
    .insert(messages)
    .values({ id: newId("msg"), bookingId, onceKey, name: name ?? template.name, channel: template.channel, recipient: to, subject, body })
    .onConflictDoNothing({ target: messages.onceKey })
    .returning({ id: messages.id });
  if (!message) return null;
  await tx.insert(jobs).values({ kind: "message", payload: { messageId: message.id } });
  return message.id;
}

/** One try. A service that is not set up is not worth a second one. */
export async function deliver(tx: Executor, messageId: string, isLast: boolean): Promise<void> {
  const [message] = await tx.select().from(messages).where(eq(messages.id, messageId));
  if (!message || message.status !== "waiting") return;
  try {
    if (message.channel === "email") await sendMail({ to: message.recipient, subject: message.subject ?? "TripIt", text: message.body });
    else await sendWhatsApp(message.recipient, message.body);
    await tx.update(messages).set({ status: "sent" }).where(eq(messages.id, messageId));
  } catch (error) {
    const isOff = error instanceof ApiError && error.status === 503;
    if (isOff || isLast) await tx.update(messages).set({ status: "failed" }).where(eq(messages.id, messageId));
    if (!isOff) throw error;
  }
}
