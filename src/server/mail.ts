import "server-only";
import { createTransport } from "nodemailer";
import { ApiError } from "@/lib/api/errors";
import { serverEnv } from "./env";

/** Without SMTP settings, development prints the email. Production says so instead of pretending (WEB-06). */
export async function sendMail(mail: { to: string; subject: string; text: string }): Promise<void> {
  const { SMTP_URL, MAIL_FROM } = serverEnv();
  if (SMTP_URL && MAIL_FROM) {
    try {
      await createTransport(SMTP_URL).sendMail({ from: MAIL_FROM, ...mail });
      return;
    } catch {
      throw new ApiError(502, "email_failed", "The email could not be sent. Nothing was saved. Please try again.");
    }
  }
  if (process.env.NODE_ENV === "production") throw new ApiError(503, "email_not_configured", "Email is not set up yet, so this could not be sent.");
  if (process.env.NODE_ENV === "development") process.stdout.write(`\nEmail to ${mail.to}: ${mail.subject}\n${mail.text}\n\n`);
}
