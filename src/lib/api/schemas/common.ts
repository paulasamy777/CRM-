import { z } from "zod";

/** Integer piastres. A float is a broken contract (PAY-02). */
export const piastres = z.number().int();
export const isoDate = z.iso.date();
export const isoDateTime = z.iso.datetime({ offset: true });
export const nothing = z.unknown().transform(() => undefined);

export const personRef = z.object({ id: z.string(), name: z.string() });
export type PersonRef = z.infer<typeof personRef>;
