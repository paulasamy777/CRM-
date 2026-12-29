import "server-only";
import { z } from "zod";
import { preferencesSchema } from "@/lib/api/schemas/session";

export const signInInput = z.object({ email: z.string().max(320), password: z.string().max(200) });
export const preferencesInput = preferencesSchema.partial();
