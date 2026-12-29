import { pickSeats } from "../../rooming";
import type { AdminApi } from "../http";
import type { Board, BoardKind } from "../schemas/logistics";
import { db, newId, type BookingRecord } from "./db";
import { invalid, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const travellersOf = (tripId: string) => db().bookings.filter((booking) => booking.tripId === tripId && booking.status === "confirmed");

/** What the booking page shows under "Trip day". */
export function placeOf(kind: BoardKind, bookingId: string): string | null {
  const place = db().places[kind].get(bookingId);
  const unit = place && db().units.find((item) => item.id === place.unitId);
  return unit ? (place.seat ? `${unit.name}, seat ${place.seat}` : unit.name) : null;
}

function toBoard(kind: BoardKind, tripId: string): Board {
  mustFind(db().trips, tripId, "this trip");
  const bookings = travellersOf(tripId);
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  const friendOf = (booking: BookingRecord) => {
    const friend = booking.roomPick ? byId.get(booking.roomPick) : undefined;
    return friend?.roomPick === booking.id ? { id: friend.id, name: friend.traveller.name } : null;
  };
  return {
    tripId,
    kind,
    canEdit: currentMockStaff().permissions.includes("logistics.manage"),
    units: db().units.filter((unit) => unit.tripId === tripId && unit.kind === kind).map(({ id, name, capacity }) => ({ id, name, capacity })),
    travellers: bookings
      .map((booking) => {
        const place = db().places[kind].get(booking.id);
        return { id: booking.id, name: booking.traveller.name, gender: booking.traveller.gender, grade: booking.traveller.grade, friend: friendOf(booking), unitId: place?.unitId ?? null, seat: place?.seat ?? null };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  };
}

const inside = (kind: BoardKind, tripId: string, unitId: string) => travellersOf(tripId).filter((booking) => db().places[kind].get(booking.id)?.unitId === unitId);

export const logisticsMock: AdminApi["logistics"] = {
  board: (kind, tripId, signal) => respond(() => toBoard(kind, tripId), { signal }),
  addUnits: (kind, tripId, { names, capacity }) =>
    respond(
      () => {
        const taken = new Set(toBoard(kind, tripId).units.map((unit) => unit.name.toLowerCase()));
        const double = names.find((name) => taken.has(name.toLowerCase()));
        if (double) throw invalid(`${double} already exists.`);
        db().units.push(...names.map((name) => ({ id: newId("unit"), tripId, kind, name, capacity })));
        return toBoard(kind, tripId);
      },
      { write: true },
    ),
  updateUnit: (kind, tripId, unitId, { name, capacity }) =>
    respond(
      () => {
        const unit = mustFind(db().units, unitId, "this place");
        const people = inside(kind, tripId, unitId);
        const highest = Math.max(0, ...people.map((booking) => db().places[kind].get(booking.id)?.seat ?? 0));
        if (people.length > capacity) throw invalid(`${people.length} people are in ${unit.name}. Move some out first.`);
        if (highest > capacity) throw invalid(`Someone sits in seat ${highest}. Change that seat first.`);
        if (toBoard(kind, tripId).units.some((item) => item.id !== unitId && item.name.toLowerCase() === name.toLowerCase())) throw invalid(`${name} already exists.`);
        Object.assign(unit, { name, capacity });
        return toBoard(kind, tripId);
      },
      { write: true },
    ),
  removeUnit: (kind, tripId, unitId) =>
    respond(
      () => {
        for (const booking of inside(kind, tripId, unitId)) db().places[kind].delete(booking.id);
        db().units = db().units.filter((unit) => unit.id !== unitId);
        return toBoard(kind, tripId);
      },
      { write: true },
    ),
  move: (kind, tripId, { bookingIds, unitId, seat }) =>
    respond(
      () => {
        const places = db().places[kind];
        if (unitId === null) {
          for (const id of bookingIds) places.delete(id);
          return toBoard(kind, tripId);
        }
        const unit = mustFind(db().units, unitId, "this place");
        const others = inside(kind, tripId, unitId).filter((booking) => !bookingIds.includes(booking.id));
        if (others.length + bookingIds.length > unit.capacity) {
          const free = Math.max(0, unit.capacity - others.length);
          throw invalid(`${unit.name} has ${free === 0 ? "no places" : free === 1 ? "1 place" : `${free} places`} left.`);
        }
        const taken = others.map((booking) => places.get(booking.id)?.seat ?? 0);
        if (seat && taken.includes(seat)) throw invalid(`Seat ${seat} is taken.`);
        const seats = kind === "buses" ? (seat ? [seat] : pickSeats(unit.capacity, taken, bookingIds.length)!) : null;
        bookingIds.forEach((id, index) => places.set(id, { unitId, seat: seats?.[index] ?? null }));
        return toBoard(kind, tripId);
      },
      { write: true },
    ),
};
