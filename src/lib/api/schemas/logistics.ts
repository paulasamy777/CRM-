import { z } from "zod";
import { genderSchema } from "./booking";

/** Rooms and buses are the same board: places with a size, and travellers in them (OFF-04). */
export const boardKindSchema = z.enum(["rooms", "buses"]);
export type BoardKind = z.infer<typeof boardKindSchema>;

export const unitSchema = z.object({ id: z.string(), name: z.string(), capacity: z.number().int() });
export type Unit = z.infer<typeof unitSchema>;

export const boardTravellerSchema = z.object({
  /** The booking. */
  id: z.string(),
  name: z.string(),
  gender: genderSchema,
  grade: z.string().nullable(),
  /** Only a match, never a pick that is still waiting. */
  friend: z.object({ id: z.string(), name: z.string() }).nullable(),
  unitId: z.string().nullable(),
  /** Buses only. */
  seat: z.number().int().nullable(),
});
export type BoardTraveller = z.infer<typeof boardTravellerSchema>;

export const boardSchema = z.object({ tripId: z.string(), kind: boardKindSchema, units: z.array(unitSchema), travellers: z.array(boardTravellerSchema), canEdit: z.boolean() });
export type Board = z.infer<typeof boardSchema>;
