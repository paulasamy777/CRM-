import { addDays, cairoDate, fromCairoInput, type IsoDate, type IsoDateTime } from "../../../dates";

/** Everything in the mock data sits around today, so it never looks old. */
export const today = (): IsoDate => cairoDate();
export const day = (offset: number): IsoDate => addDays(today(), offset);
export const at = (offset: number, time = "12:00"): IsoDateTime => fromCairoInput(`${day(offset)}T${time}`);
export const minutesFromNow = (minutes: number): IsoDateTime => new Date(Date.now() + minutes * 60_000).toISOString();
export const now = (): IsoDateTime => new Date().toISOString();
