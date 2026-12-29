import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { addHistory, loadBooking, type LoadedBooking } from "./bookings";
import { db, type Executor } from "./db";
import { invalid, notFound } from "./errors";
import { familyName, type Family } from "./family-session";
import { bookings, schools, trips } from "./schema";

const past = (moment: string | null) => moment !== null && Date.parse(moment) <= Date.now();

/** The shape of `RoomMatch` in the website repository, or null when the trip has it off (WEB-80..82). */
export async function roomState(tx: Executor, { row, trip }: LoadedBooking, withNames = true) {
  const { room } = trip;
  if (!room.enabled || row.status !== "confirmed") return null;
  const people = await tx
    .select({ id: bookings.id, name: bookings.travellerName, school: schools.name, pick: bookings.roomPick })
    .from(bookings)
    .leftJoin(schools, eq(schools.id, bookings.schoolId))
    .where(and(eq(bookings.tripId, trip.id), eq(bookings.status, "confirmed")))
    .orderBy(asc(bookings.travellerName));
  const byId = new Map(people.map((person) => [person.id, person]));
  const partnerOf = (id: string) => {
    const friend = byId.get(byId.get(id)?.pick ?? "");
    return friend?.pick === id ? friend : null;
  };
  const toFriend = (person: (typeof people)[number] | null | undefined) => (person ? { travellerId: person.id, fullName: person.name, school: person.school } : null);
  const matched = partnerOf(row.id);
  const picked = byId.get(row.roomPick ?? "") ?? null;
  const state = room.closedByStaff || past(room.closesAt) ? "closed" : matched ? "matched" : room.opensAt && !past(room.opensAt) ? "not_open" : !picked ? "open" : partnerOf(picked.id) ? "declined" : "pending";
  const canPick = state === "open" || state === "declined";
  return {
    state,
    opensAt: room.opensAt,
    closesAt: room.closesAt,
    // One booking holds one pick, so the website asks for one friend.
    peerLimit: 1,
    pickedFriend: toFriend(picked),
    matchedWith: toFriend(matched),
    candidates: canPick && withNames ? people.filter((person) => person.id !== row.id && !partnerOf(person.id)).map((person) => toFriend(person)!) : [],
  };
}

/** Two friends who pick each other at the same moment wait for each other here, so it is always a match. */
export function pickFriend(family: Family, { travellerId, friendTravellerId }: { travellerId: string; friendTravellerId: string }) {
  return db().transaction(async (tx) => {
    const mine = eq(bookings.familyId, family.id);
    const { trip } = await loadBooking(tx, travellerId, mine);
    await tx.select({ id: trips.id }).from(trips).where(eq(trips.id, trip.id)).for("update");
    const booking = await loadBooking(tx, travellerId, mine);
    const now = await roomState(tx, booking);
    if (!now) throw notFound("Room with a friend for this trip");
    if (now.state === "closed") throw invalid("Picks are closed.");
    if (now.state === "not_open") throw invalid("Picks are not open yet.");
    if (now.state === "matched") throw invalid("You already have a match.");
    if (now.state === "pending") throw invalid("You already picked a friend. Wait until they pick you back.");
    const friend = now.candidates.find((person) => person.travellerId === friendTravellerId);
    if (!friend) throw invalid("This friend can't be picked any more. Choose someone else.");
    await tx.update(bookings).set({ roomPick: friendTravellerId }).where(eq(bookings.id, travellerId));
    await addHistory(tx, familyName(family), booking, { action: "Room with a friend", after: friend.fullName });
    return roomState(tx, await loadBooking(tx, travellerId));
  });
}
