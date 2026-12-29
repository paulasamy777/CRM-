import "server-only";
import { z } from "zod";

const text = z.string().min(1).optional();
const password = z.string().min(10).optional();

/** Server settings, explained in .env.example. None of them reaches the browser (ENG-05). */
const schema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is not set"),
    APP_ORIGIN: z.url().default("http://localhost:3000"),
    WEBSITE_ORIGIN: z.url().default("http://localhost:3001"),
    REVALIDATE_SECRET: z.string().min(32).optional(),
    FILE_SECRET: z.string().min(32).optional(),
    UPLOADS_DIR: z.string().default("./uploads"),
    /** For a demo on a host without a disk of its own, such as Vercel. */
    FILES_IN_DATABASE: z.enum(["true", "false"]).optional(),
    /** The same database without a connection pooler in between, for the locks and the tables at the start. */
    DATABASE_URL_UNPOOLED: text,
    SMTP_URL: text,
    MAIL_FROM: text,
    WHATSAPP_TOKEN: text,
    WHATSAPP_PHONE_ID: text,
    PAYMOB_SECRET_KEY: text,
    PAYMOB_PUBLIC_KEY: text,
    PAYMOB_HMAC_SECRET: text,
    PAYMOB_INTEGRATION_IDS: z.string().regex(/^\d+(,\d+)*$/).optional(),
    CARD_FEE_PERCENT: z.coerce.number().min(0).max(20).default(2.75),
    CARD_FEE_FIXED: z.coerce.number().int().min(0).default(300),
    /** For a demo server: stand-ins for the services that have no keys yet. */
    TEST_SERVICES: z.enum(["true", "false"]).optional(),
    FIRST_ADMIN_EMAIL: z.email().optional(),
    FIRST_ADMIN_PASSWORD: password,
    DEMO_PASSWORD: password,
  })
  .refine((env) => !env.FIRST_ADMIN_EMAIL === !env.FIRST_ADMIN_PASSWORD, "Set FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD together");

/** Development, and a demo server that says so, work without keys. Production says that a service is not set up. */
export const usesStandIns = () => process.env.NODE_ENV !== "production" || serverEnv().TEST_SERVICES === "true";

/** Read on use, not on import: `next build` runs without them. An empty value counts as not set. */
export const serverEnv = () => schema.parse(Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== "")));
