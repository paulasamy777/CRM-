import Link from "next/link";
import type { TripDetail } from "@/lib/api/schemas/trip";
import { routes } from "@/lib/routes";
import { sectionLabel } from "./sections";

/** What the trip still needs, each with a link to its section. */
export function MissingList({ trip, onOpen }: { trip: TripDetail; onOpen?: () => void }) {
  return (
    <ul className="mt-1 flex flex-col">
      {trip.missing.map(({ section, message }) => (
        <li key={message} className="py-1">
          <Link href={routes.trip(trip.id, section)} onClick={onOpen} className="font-medium underline">
            {sectionLabel(section)}
          </Link>
          : {message}
        </li>
      ))}
    </ul>
  );
}
