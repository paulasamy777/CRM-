import "server-only";
import { ApiError } from "@/lib/api/errors";
import { serverEnv, usesStandIns } from "./env";

const notReady = () => new ApiError(503, "whatsapp_not_configured", "WhatsApp is not set up yet, so this could not be sent.");

/** Says so before anything is written down as sent. */
export function assertWhatsApp(): void {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_ID } = serverEnv();
  if (!(WHATSAPP_TOKEN && WHATSAPP_PHONE_ID) && !usesStandIns()) throw notReady();
}

/**
 * WhatsApp Cloud API. The keys come from the owner (OP-04). Until then, development prints the message
 * and production says that WhatsApp is not set up, and never pretends that it was sent.
 */
export async function sendWhatsApp(phone: string, text: string): Promise<void> {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_ID } = serverEnv();
  if (WHATSAPP_TOKEN && WHATSAPP_PHONE_ID) {
    const response = await fetch(`https://graph.facebook.com/v23.0/${WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: phone.replace("+", ""), type: "text", text: { body: text } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`WhatsApp answered ${response.status}`);
    return;
  }
  if (!usesStandIns()) throw notReady();
  if (process.env.NODE_ENV !== "test") process.stdout.write(`\nWhatsApp to ${phone}:\n${text}\n\n`);
}
