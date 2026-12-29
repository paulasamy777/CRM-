import "server-only";
import { z } from "zod";
import { scopeSchema } from "@/lib/api/schemas/admin";
import { preferencesSchema } from "@/lib/api/schemas/session";
import { permissionSchema } from "@/lib/auth/permissions";

const name = z.string().trim().min(1, "Write the name").max(200);
const version = z.number().int();
const password = z.string().min(10, "Use at least 10 characters").max(200);

export const signInInput = z.object({ email: z.string().max(320), password: z.string().max(200) });
export const setPasswordInput = z.object({ token: z.string().min(1).max(200), password });
export const preferencesInput = preferencesSchema.partial();

const member = z.object({ name, roleId: z.string(), tripIds: z.array(z.string()).max(1000) });
export const inviteInput = member.extend({ email: z.email("Write an email, such as name@example.com").max(320) });
export const memberInput = member.extend({ version });
export const accessInput = z.object({ version, active: z.boolean() });

export const roleInput = z.object({ name, scope: scopeSchema, permissions: z.array(permissionSchema).transform((keys) => [...new Set(keys)]) });
export const roleSaveInput = roleInput.extend({ version });
