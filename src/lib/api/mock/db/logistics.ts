import type { BoardKind } from "../../schemas/logistics";
import type { BookingRecord } from "./types";

export interface UnitRecord {
  id: string;
  tripId: string;
  kind: BoardKind;
  name: string;
  capacity: number;
}
export interface Place {
  unitId: string;
  seat: number | null;
}

/** The Fayoum trip is half done, so both boards have work and results to show. */
export function seedPlaces(bookings: BookingRecord[]): { units: UnitRecord[]; places: Record<BoardKind, Map<string, Place>> } {
  const tripId = "trp-fayoum-desert-escape";
  const units: UnitRecord[] = [
    ...Array.from({ length: 12 }, (_, i): UnitRecord => ({ id: `room-${i + 1}`, tripId, kind: "rooms", name: `Tent ${i + 1}`, capacity: 4 })),
    { id: "bus-1", tripId, kind: "buses", name: "Bus A", capacity: 45 },
    { id: "bus-2", tripId, kind: "buses", name: "Bus B", capacity: 30 },
  ];
  const rooms = new Map<string, Place>();
  const buses = new Map<string, Place>();
  const people = bookings.filter((booking) => booking.tripId === tripId && booking.status === "confirmed");
  const byId = new Map(people.map((booking) => [booking.id, booking]));

  for (const [gender, first] of [["female", 1], ["male", 5]] as const) {
    let place = 0;
    for (const booking of people.filter((item) => item.traveller.gender === gender)) {
      const friend = booking.roomPick ? byId.get(booking.roomPick) : undefined;
      if (rooms.has(booking.id) || !friend || friend.roomPick !== booking.id || friend.traveller.gender !== gender || place >= 12) continue;
      for (const id of [booking.id, friend.id]) rooms.set(id, { unitId: `room-${first + Math.floor(place++ / 4)}`, seat: null });
    }
  }
  people.slice(0, 38).forEach((booking, index) => buses.set(booking.id, { unitId: "bus-1", seat: index + 1 }));
  return { units, places: { rooms, buses } };
}
