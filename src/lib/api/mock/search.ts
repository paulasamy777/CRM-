import { formatDateRange } from "../../dates";
import { formatPhone } from "../../phone";
import type { AdminApi } from "../http";
import { codeOf, db, familyOf, tripOf } from "./db";
import { matches, respond } from "./runtime";
import { currentMockStaff } from "./session";

const LIMIT = 5;

export const searchMock: AdminApi["search"] = (q, signal) =>
  respond(
    () => {
      const { trips, bookings, families } = db();
      const { permissions } = currentMockStaff();
      return {
        trips: !permissions.includes("trips.view")
          ? []
          : trips
              .filter(({ basics }) => matches(q, [basics.name, basics.destination]))
              .slice(0, LIMIT)
              .map(({ id, basics }) => ({ id, title: basics.name, detail: formatDateRange(basics.startDate, basics.endDate) })),
        bookings: !permissions.includes("bookings.view")
          ? []
          : bookings
              .filter((booking) => matches(q, [booking.traveller.name, codeOf(booking), familyOf(booking).name, familyOf(booking).phone]))
              .slice(0, LIMIT)
              .map((booking) => ({ id: booking.id, title: booking.traveller.name, detail: `${codeOf(booking)} · ${tripOf(booking).basics.name}` })),
        families: !permissions.includes("families.view")
          ? []
          : families
              .filter((family) => matches(q, [family.name, family.email, family.phone]))
              .slice(0, LIMIT)
              .map((family) => ({ id: family.id, title: family.name, detail: formatPhone(family.phone) })),
      };
    },
    { signal },
  );
