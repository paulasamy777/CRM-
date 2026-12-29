import type { BoardKind } from "@/lib/api/schemas/logistics";

/** The words that differ between the two boards. */
export const COPY: Record<BoardKind, { title: string; one: string; many: string; add: string; prefix: string; capacity: string; capacityDefault: number; empty: string }> = {
  rooms: { title: "Rooms", one: "room", many: "rooms", add: "Add rooms", prefix: "Room", capacity: "Beds in each", capacityDefault: 4, empty: "Add the rooms of the hotel or camp, then put students in them." },
  buses: { title: "Buses", one: "bus", many: "buses", add: "Add buses", prefix: "Bus", capacity: "Seats in each", capacityDefault: 45, empty: "Add the buses of this trip, then put students on them." },
};
