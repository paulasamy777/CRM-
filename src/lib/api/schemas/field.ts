import { z } from "zod";
import { permissionStatusSchema } from "./booking";

/** The first two always exist. The trip manager adds more, such as a lunch stop. */
export const STOPS = ["Going", "Coming back"];
/** The booking code in a QR code of a boarding pass, or null for any other QR code. */
export const readBoardingCode = (text: string) => /^tripit:board:(TP-\d{1,9})$/i.exec(text.trim())?.[1].toUpperCase() ?? null;

export const fieldTripSchema = z.object({ id: z.string(), name: z.string(), destination: z.string(), startDate: z.string(), endDate: z.string(), departureTime: z.string().nullable(), travellers: z.number().int() });
export type FieldTrip = z.infer<typeof fieldTripSchema>;

export const fieldTravellerSchema = z.object({
  /** The booking. */
  id: z.string(),
  code: z.string(),
  name: z.string(),
  grade: z.string().nullable(),
  school: z.string().nullable(),
  booker: z.object({ name: z.string(), phone: z.string() }),
  emergency: z.object({ name: z.string(), phone: z.string() }),
  health: z.object({ dietary: z.string(), medical: z.string(), requests: z.string() }),
  permission: permissionStatusSchema,
  room: z.string().nullable(),
  bus: z.string().nullable(),
  photoConsent: z.boolean(),
});
export type FieldTraveller = z.infer<typeof fieldTravellerSchema>;

export const scanSchema = z.object({
  /** Made on the phone, so the same scan never counts twice (OFF-11). */
  id: z.string().regex(/^[\w-]{8,64}$/),
  bookingId: z.string().max(64),
  stop: z.string().trim().min(1).max(40),
  present: z.boolean(),
  at: z.iso.datetime(),
});
export type Scan = z.infer<typeof scanSchema>;

/** Everything a trip needs with no signal (OFF-10). `scans` holds the latest one of every traveller at every stop. */
export const rosterSchema = z.object({ trip: fieldTripSchema, travellers: z.array(fieldTravellerSchema), scans: z.array(scanSchema), at: z.string() });
export type Roster = z.infer<typeof rosterSchema>;

export const scanResultSchema = z.object({ scans: z.array(scanSchema), refused: z.array(z.object({ id: z.string(), reason: z.string() })) });

export const ARRIVAL_KINDS = ["arrived", "leaving", "custom"] as const;
export const arrivalInputSchema = z.object({
  id: z.string().regex(/^[\w-]{8,64}$/),
  kind: z.enum(ARRIVAL_KINDS),
  /** Only for "custom". */
  text: z.string().trim().max(500).default(""),
  /** Also on the trip page. Only for "custom". */
  isPublic: z.boolean().default(false),
});
export type ArrivalInput = z.infer<typeof arrivalInputSchema>;
export const arrivalSchema = z.object({ id: z.string(), kind: z.enum(ARRIVAL_KINDS), title: z.string(), body: z.string(), by: z.string(), at: z.string(), sent: z.number().int(), waiting: z.number().int(), failed: z.number().int() });
export type Arrival = z.infer<typeof arrivalSchema>;

export const albumPhotoSchema = z.object({ id: z.string(), url: z.string(), bookingIds: z.array(z.string()), at: z.string() });
export type AlbumPhoto = z.infer<typeof albumPhotoSchema>;
