import { z } from "zod";
import { permissionSchema } from "../../auth/permissions";

export const preferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]),
  density: z.enum(["comfortable", "compact"]),
  /** Last date range, such as "30d" or "2027-01-01..2027-01-31". */
  range: z.string().nullable(),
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
