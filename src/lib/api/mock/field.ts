import { addDays, cairoDate, formatDateRange } from "../../dates";
import { defaultTemplates } from "../../defaults";
import { fillTemplate } from "../../template";
import type { AdminApi } from "../http";
import type { AlbumPhoto, Arrival, FieldTrip, Scan } from "../schemas/field";
import { codeOf, db, type BookingRecord } from "./db";
import { samplePdf } from "./exports";
import { placeOf } from "./logistics";
import { invalid, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const kept = { scans: new Map<string, Scan & { tripId: string }>(), arrivals: [] as (Arrival & { tripId: string })[], photos: [] as (AlbumPhoto & { tripId: string })[] };

const goingTo = (tripId: string) => db().bookings.filter((booking) => booking.tripId === tripId && booking.status === "confirmed").toSorted((a, b) => a.traveller.name.localeCompare(b.traveller.name));

function toTrip(id: string): FieldTrip {
  const { basics } = mustFind(db().trips, id, "this trip");
  return { id, name: basics.name, destination: basics.destination, startDate: basics.startDate, endDate: basics.endDate, departureTime: basics.departureTime, travellers: goingTo(id).length };
}

const toTraveller = (booking: BookingRecord) => {
  const family = db().families.find((item) => item.id === booking.familyId)!;
  return {
    id: booking.id,
    code: codeOf(booking),
    name: booking.traveller.name,
    grade: booking.traveller.grade,
    school: db().schools.find((school) => school.id === booking.traveller.schoolId)?.name ?? null,
    booker: { name: family.name, phone: family.phone },
    emergency: booking.emergency,
    health: booking.health,
    permission: booking.permission.status,
    room: placeOf("rooms", booking.id),
    bus: placeOf("buses", booking.id),
    photoConsent: false,
  };
};

function latest(tripId: string): Scan[] {
  const last = new Map<string, Scan>();
  for (const { tripId: trip, ...scan } of kept.scans.values()) {
    const key = `${scan.stop}:${scan.bookingId}`;
    if (trip === tripId && (last.get(key)?.at ?? "") <= scan.at) last.set(key, scan);
  }
  return [...last.values()];
}

const mine = <T extends { tripId: string }>(rows: T[], tripId: string) => rows.filter((row) => row.tripId === tripId).map(({ tripId: _tripId, ...row }) => row);
const TITLES = { arrived: ["Arrived safely", "tpl-arrived"], leaving: ["On the way back", "tpl-leaving"], custom: ["News from the trip", "tpl-trip-update"] } as const;

export const fieldMock: AdminApi["field"] = {
  trips: (signal) =>
    respond(() => db().trips.filter((trip) => trip.status === "published" && trip.basics.endDate >= addDays(cairoDate(), -3)).map((trip) => toTrip(trip.id)).toSorted((a, b) => a.startDate.localeCompare(b.startDate)), { signal }),
  roster: (tripId, signal) => respond(() => ({ trip: toTrip(tripId), travellers: goingTo(tripId).map(toTraveller), scans: latest(tripId), at: new Date().toISOString() }), { signal }),
  sendScans: (tripId, scans) =>
    respond(
      () => {
        const known = new Set(goingTo(tripId).map((booking) => booking.id));
        for (const scan of scans) if (known.has(scan.bookingId) && !kept.scans.has(scan.id)) kept.scans.set(scan.id, { ...scan, tripId });
        return { scans: latest(tripId), refused: scans.filter((scan) => !known.has(scan.bookingId)).map(({ id }) => ({ id, reason: "This traveller is not on this trip any more." })) };
      },
      { write: true },
    ),
  sheet: async (tripId) => new Blob([await respond(() => samplePdf(["TripIt sample trip sheet", toTrip(tripId).name, ...goingTo(tripId).map((booking) => `${codeOf(booking)} ${booking.traveller.name}`)]))], { type: "application/pdf" }),
  arrivals: (tripId, signal) => respond(() => mine(kept.arrivals, tripId), { signal }),
  sendArrival: (tripId, { id, kind, text }) =>
    respond(
      () => {
        if (kind === "custom" && !text) throw invalid("Write the message first.", { text: "Write the message first." });
        if (!kept.arrivals.some((row) => row.id === id)) {
          const trip = toTrip(tripId);
          const [title, templateId] = TITLES[kind];
          const values = Object.entries({ trip_name: trip.name, trip_dates: formatDateRange(trip.startDate, trip.endDate) }).map(([key, sample]) => ({ key, label: key, sample }));
          const body = kind === "custom" ? text : fillTemplate(defaultTemplates().find((template) => template.id === templateId)!.body, values);
          kept.arrivals.unshift({ tripId, id, kind, title, body, by: currentMockStaff().user.name, at: new Date().toISOString(), sent: new Set(goingTo(tripId).map((booking) => booking.familyId)).size, waiting: 0, failed: 0 });
        }
        return mine(kept.arrivals, tripId);
      },
      { write: true },
    ),
  album: (tripId, signal) => respond(() => mine(kept.photos, tripId), { signal }),
  addPhoto: (tripId, { id, file, bookingIds }) =>
    respond(
      () => {
        if (!kept.photos.some((photo) => photo.id === id)) kept.photos.unshift({ tripId, id, url: URL.createObjectURL(file), bookingIds, at: new Date().toISOString() });
        return mine(kept.photos, tripId);
      },
      { write: true },
    ),
  tagPhoto: (tripId, photoId, bookingIds) =>
    respond(
      () => {
        mustFind(kept.photos, photoId, "this photo").bookingIds = bookingIds;
        return mine(kept.photos, tripId);
      },
      { write: true },
    ),
  removePhoto: (tripId, photoId) =>
    respond(
      () => {
        mustFind(kept.photos, photoId, "this photo");
        kept.photos = kept.photos.filter((photo) => photo.id !== photoId);
        return mine(kept.photos, tripId);
      },
      { write: true },
    ),
};
