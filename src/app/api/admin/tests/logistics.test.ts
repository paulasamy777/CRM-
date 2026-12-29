import { describe, expect, it } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { failsWith, MANAGER, signInAs, STAFF, url, useRealApi } from "./browser";

const TRIP = "trp-galala-weekend";

describe.skipIf(!url)("rooms and buses", () => {
  useRealApi();
  const people = async () => (await api.logistics.board("rooms", TRIP)).travellers.map((person) => person.id);

  it("adds, renames and removes rooms, and puts people back when a room goes", async () => {
    const before = await api.logistics.board("rooms", TRIP);
    const board = await api.logistics.addUnits("rooms", TRIP, { names: ["Tent 1", "Tent 2"], capacity: 2 });
    expect(board.units).toHaveLength(before.units.length + 2);
    await expect(api.logistics.addUnits("rooms", TRIP, { names: ["tent 1"], capacity: 2 })).rejects.toEqual(failsWith(422, "tent 1 already exists."));
    const room = board.units.at(-1)!;
    const [a, b, c] = await people();
    await api.logistics.move("rooms", TRIP, { bookingIds: [a, b], unitId: room.id });
    await expect(api.logistics.move("rooms", TRIP, { bookingIds: [c], unitId: room.id })).rejects.toEqual(failsWith(422, "Tent 2 has no places left."));
    await expect(api.logistics.updateUnit("rooms", TRIP, room.id, { name: "Tent 2", capacity: 1 })).rejects.toEqual(failsWith(422, "2 people are in Tent 2. Move some out first."));
    expect((await api.bookings.get(a)).roomName).toBe("Tent 2");
    await api.logistics.updateUnit("rooms", TRIP, room.id, { name: "Big tent", capacity: 4 });
    expect((await api.bookings.get(a)).roomName).toBe("Big tent");
    const after = await api.logistics.removeUnit("rooms", TRIP, room.id);
    expect(after.travellers.find((person) => person.id === a)!.unitId).toBeNull();
    expect((await api.audit.list({ q: "Rooms" })).rowCount).toBe(4);
  });

  it("gives every person one seat, also when two people work at once", async () => {
    const { units } = await api.logistics.addUnits("buses", TRIP, { names: ["Coach X"], capacity: 4 });
    const bus = units.at(-1)!.id;
    const [a, b, c, d, e] = await people();
    await api.logistics.move("buses", TRIP, { bookingIds: [a], unitId: bus, seat: 2 });
    await expect(api.logistics.move("buses", TRIP, { bookingIds: [b], unitId: bus, seat: 2 })).rejects.toEqual(failsWith(422, "Seat 2 is taken."));
    await expect(api.logistics.move("buses", TRIP, { bookingIds: [b], unitId: bus, seat: 9 })).rejects.toEqual(failsWith(422));
    const tries = await Promise.allSettled([api.logistics.move("buses", TRIP, { bookingIds: [b, c], unitId: bus }), api.logistics.move("buses", TRIP, { bookingIds: [d, e], unitId: bus })]);
    expect(tries.map((item) => item.status).toSorted()).toEqual(["fulfilled", "rejected"]);
    const seats = (await api.logistics.board("buses", TRIP)).travellers.flatMap((person) => (person.unitId === bus ? [person.seat] : []));
    expect(seats.toSorted()).toEqual([2, 3, 4]);
    await api.logistics.move("buses", TRIP, { bookingIds: [a], unitId: null });
    expect((await api.bookings.get(a)).busSeat).toBeNull();
  });

  it("stays inside the trips of a trip manager", async () => {
    await signInAs(STAFF);
    const all = (await api.trips.list({ pageSize: 100 })).rows.map((trip) => trip.id);
    await signInAs(MANAGER);
    const mine = (await api.trips.list({ pageSize: 100 })).rows.map((trip) => trip.id);
    await expect(api.logistics.board("rooms", all.find((id) => !mine.includes(id))!)).rejects.toEqual(failsWith(404));
    expect((await api.logistics.board("rooms", mine[0])).canEdit).toBe(true);
  });
});
