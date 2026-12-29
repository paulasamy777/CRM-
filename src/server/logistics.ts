import "server-only";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Board, BoardKind } from "@/lib/api/schemas/logistics";
import { pickSeats } from "@/lib/rooming";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { invalid, notFound } from "./errors";
import { newId } from "./ids";
import { bookings, places, trips, units } from "./schema";
import { can, type Staff } from "./session";
import { tripScope } from "./trips";

const NAMES: Record<BoardKind, string> = { rooms: "Rooms", buses: "Buses" };

async function tripName(tx: Executor, staff: Staff, id: string): Promise<string> {
  const [trip] = await tx.select({ name: trips.name }).from(trips).where(and(eq(trips.id, id), tripScope(staff)));
  if (!trip) throw notFound("this trip");
  return trip.name;
}

/** The rooms or the buses of a trip, and everyone who paid for it (OFF-04). */
export async function getBoard(staff: Staff, kind: BoardKind, tripId: string, tx: Executor = db()): Promise<Board> {
  await tripName(tx, staff, tripId);
  const people = await tx
    .select({ id: bookings.id, name: bookings.travellerName, gender: bookings.gender, grade: bookings.grade, pick: bookings.roomPick, unitId: places.unitId, seat: places.seat })
    .from(bookings)
    .leftJoin(places, and(eq(places.bookingId, bookings.id), eq(places.kind, kind)))
    .where(and(eq(bookings.tripId, tripId), eq(bookings.status, "confirmed")));
  const byId = new Map(people.map((person) => [person.id, person]));
  return {
    tripId,
    kind,
    canEdit: can(staff, "logistics.manage"),
    units: await tx.select({ id: units.id, name: units.name, capacity: units.capacity }).from(units).where(and(eq(units.tripId, tripId), eq(units.kind, kind))).orderBy(asc(units.position)),
    travellers: people
      .map(({ pick, ...person }) => {
        const friend = byId.get(pick ?? "");
        return { ...person, friend: friend?.pick === person.id ? { id: friend.id, name: friend.name } : null };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Changes to the places of one trip wait for each other, so a bed or a seat is never given twice. */
function change(staff: Staff, kind: BoardKind, tripId: string, work: (tx: Tx, board: Board) => Promise<string>): Promise<Board> {
  return db().transaction(async (tx) => {
    await tx.select({ id: trips.id }).from(trips).where(eq(trips.id, tripId)).for("update");
    const name = await tripName(tx, staff, tripId);
    const after = await work(tx, await getBoard(staff, kind, tripId, tx));
    await addAudit(tx, staff, { area: "trip", record: { id: tripId, label: name }, action: NAMES[kind], after });
    return getBoard(staff, kind, tripId, tx);
  });
}

const count = (number: number, one: string) => `${number} ${number === 1 ? one : `${one}s`}`;
const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const addUnits = (staff: Staff, kind: BoardKind, tripId: string, { names, capacity }: { names: string[]; capacity: number }) =>
  change(staff, kind, tripId, async (tx, board) => {
    const double = names.find((name, index) => board.units.some((unit) => isSame(unit.name, name)) || names.findIndex((other) => isSame(other, name)) !== index);
    if (double) throw invalid(`${double} already exists.`);
    await tx.insert(units).values(names.map((name) => ({ id: newId("unit"), tripId, kind, name, capacity })));
    return `Added ${names.join(", ")}`;
  });

function unitOf(board: Board, id: string) {
  const unit = board.units.find((item) => item.id === id);
  if (!unit) throw notFound("this place");
  return unit;
}

export const saveUnit = (staff: Staff, kind: BoardKind, tripId: string, unitId: string, { name, capacity }: { name: string; capacity: number }) =>
  change(staff, kind, tripId, async (tx, board) => {
    const unit = unitOf(board, unitId);
    const inside = board.travellers.filter((person) => person.unitId === unitId);
    const highest = Math.max(0, ...inside.map((person) => person.seat ?? 0));
    if (inside.length > capacity) throw invalid(`${inside.length} people are in ${unit.name}. Move some out first.`);
    if (highest > capacity) throw invalid(`Someone sits in seat ${highest}. Change that seat first.`);
    if (board.units.some((item) => item.id !== unitId && isSame(item.name, name))) throw invalid(`${name} already exists.`);
    await tx.update(units).set({ name, capacity }).where(eq(units.id, unitId));
    return `${unit.name}, ${count(unit.capacity, "place")} is now ${name}, ${count(capacity, "place")}`;
  });

export const removeUnit = (staff: Staff, kind: BoardKind, tripId: string, unitId: string) =>
  change(staff, kind, tripId, async (tx, board) => {
    const unit = unitOf(board, unitId);
    await tx.delete(units).where(eq(units.id, unitId));
    return `Removed ${unit.name}`;
  });

export const movePeople = (staff: Staff, kind: BoardKind, tripId: string, { bookingIds, unitId, seat }: { bookingIds: string[]; unitId: string | null; seat?: number }) =>
  change(staff, kind, tripId, async (tx, board) => {
    const ids = [...new Set(bookingIds)];
    const people = board.travellers.filter((person) => ids.includes(person.id));
    if (people.length !== ids.length) throw invalid("Someone in this group is not on the trip any more. Load the page again.");
    const names = people.map((person) => person.name).join(", ");
    const clear = () => tx.delete(places).where(and(eq(places.kind, kind), inArray(places.bookingId, ids)));
    if (unitId === null) {
      await clear();
      return `${names}: no place yet`;
    }
    const unit = unitOf(board, unitId);
    // A cancelled booking has no place, so what is on the board is what is taken.
    const others = await tx.select({ seat: places.seat }).from(places).where(and(eq(places.unitId, unitId), sql`${places.bookingId} <> all(${sql.param(ids)}::text[])`, ne(places.kind, kind === "rooms" ? "buses" : "rooms")));
    if (others.length + ids.length > unit.capacity) {
      const free = Math.max(0, unit.capacity - others.length);
      throw invalid(`${unit.name} has ${free === 0 ? "no places" : count(free, "place")} left.`);
    }
    const taken = others.map((place) => place.seat ?? 0);
    if (seat && (kind === "rooms" || seat > unit.capacity)) throw invalid(`There is no seat ${seat}.`);
    if (seat && taken.includes(seat)) throw invalid(`Seat ${seat} is taken.`);
    const seats = kind === "buses" ? (seat ? [seat] : pickSeats(unit.capacity, taken, ids.length)!) : null;
    if (seats && seats.length !== ids.length) throw invalid("Move one person at a time to a seat.");
    await clear();
    await tx.insert(places).values(ids.map((bookingId, index) => ({ bookingId, kind, unitId, seat: seats?.[index] ?? null })));
    return `${names}: ${unit.name}`;
  });
