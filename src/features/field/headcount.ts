import type { Scan } from "@/lib/api/schemas/field";
import { STOPS } from "@/lib/api/schemas/field";

/** Who is on board at a stop: what the server knows, and on top what this phone still has to send. */
export function onBoard(scans: readonly Scan[], stop: string): Set<string> {
  const last = new Map<string, Scan>();
  for (const scan of scans) if (scan.stop === stop && (last.get(scan.bookingId)?.at ?? "") <= scan.at) last.set(scan.bookingId, scan);
  return new Set([...last.values()].filter((scan) => scan.present).map((scan) => scan.bookingId));
}

/** The two that always exist, then the ones that someone added, oldest first. */
export const stopsOf = (scans: readonly Scan[], added: readonly string[] = []): string[] => [...new Set([...STOPS, ...scans.toSorted((a, b) => a.at.localeCompare(b.at)).map((scan) => scan.stop), ...added])];
