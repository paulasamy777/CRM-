import "server-only";
import { z } from "zod";

const text = z.string().min(1).optional();
const password = z.string().min(10).optional();

/** Server settings, explained in .env.example. None of them reaches the browser (ENG-05). */
const schema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is not set"),
    APP_ORIGIN: z.url().default("http://localhost:3000"),
    SMTP_URL: text,
    MAIL_FROM: text,
    FIRST_ADMIN_EMAIL: z.email().optional(),
    FIRST_ADMIN_PASSWORD: password,
    DEMO_PASSWORD: password,
  })
  .refine((env) => !env.FIRST_ADMIN_EMAIL === !env.FIRST_ADMIN_PASSWORD, "Set FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD together");

/** Read on use, not on import: `next build` runs without them. An empty value counts as not set. */
export const serverEnv = () => schema.parse(Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== "")));
