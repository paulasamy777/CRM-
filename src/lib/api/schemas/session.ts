import { z } from "zod";
import { permissionSchema } from "../../auth/permissions";

/** How one person set up one table. Column ids the app no longer has are ignored. */
export const tableLayoutSchema = z.object({
  order: z.array(z.string()),
  hidden: z.array(z.string()),
});
export type TableLayout = z.infer<typeof tableLayoutSchema>;

export const tablePreferencesSchema = z.object({
  /** null means the standard columns. */
  layout: tableLayoutSchema.nullable(),
  widths: z.record(z.string(), z.number()),
});
export type TablePreferences = z.infer<typeof tablePreferencesSchema>;

export const preferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]),
  density: z.enum(["comfortable", "compact"]),
  /** Last date range, such as "30d" or "2027-01-01..2027-01-31". */
  range: z.string().nullable(),
  /** By table name, such as "bookings". A PATCH replaces only the tables it names. */
  tables: z.record(z.string(), tablePreferencesSchema),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export const staffSessionSchema = z.object({
  user: z.object({ id: z.string(), name: z.string(), email: z.string(), roleName: z.string() }),
  /** Keys this app does not know yet are dropped, so a newer API never breaks sign-in. */
  permissions: z.array(z.string()).transform((keys) => keys.filter((key) => permissionSchema.safeParse(key).success) as z.infer<typeof permissionSchema>[]),
  /** "assigned" means only the trips this person manages. */
  scope: z.enum(["all", "assigned"]),
  preferences: preferencesSchema,
});
export type StaffSession = z.infer<typeof staffSessionSchema>;

export const navCountsSchema = z.object({ requests: z.number().int(), documents: z.number().int() });
export type NavCounts = z.infer<typeof navCountsSchema>;
