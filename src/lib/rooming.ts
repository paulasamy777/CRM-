import type { Board, BoardTraveller } from "./api/schemas/logistics";

export type Block = [BoardTraveller] | [BoardTraveller, BoardTraveller];

/** Matched friends who are in the same place move as one block (design 10.3). */
export function toBlocks(travellers: readonly BoardTraveller[]): Block[] {
  const byId = new Map(travellers.map((item) => [item.id, item]));
  const done = new Set<string>();
  const blocks: Block[] = [];
  for (const traveller of travellers) {
    if (done.has(traveller.id)) continue;
    const friend = traveller.friend ? byId.get(traveller.friend.id) : undefined;
    done.add(traveller.id);
    if (friend) done.add(friend.id);
    blocks.push(friend ? [traveller, friend] : [traveller]);
  }
  return blocks;
}

export interface UnitWarnings {
  over: number;
  /** Rooms only. Whether this should be refused is still open with the owner. */
  mixed: boolean;
  /** "Farida Ali and Jana Sherif" */
  split: string[];
}

export function warningsOf(board: Board, unitId: string): UnitWarnings {
  const unit = board.units.find((item) => item.id === unitId)!;
  const inside = board.travellers.filter((item) => item.unitId === unitId);
  return {
    over: Math.max(0, inside.length - unit.capacity),
    mixed: board.kind === "rooms" && new Set(inside.map((item) => item.gender)).size > 1,
    split: inside.flatMap(({ name, friend }) => {
      const other = friend && board.travellers.find((item) => item.id === friend.id);
      // Not placed yet is unfinished, not split.
      return other && other.unitId !== null && other.unitId !== unitId ? [`${name} and ${friend.name}`] : [];
    }),
  };
}

/** The free seats closest to the front, next to each other when there is such a place. */
export function pickSeats(capacity: number, taken: readonly number[], count: number): number[] | null {
  const free = Array.from({ length: capacity }, (_, index) => index + 1).filter((seat) => !taken.includes(seat));
  if (free.length < count) return null;
  const start = free.findIndex((seat, index) => free[index + count - 1] === seat + count - 1);
  return start < 0 ? free.slice(0, count) : free.slice(start, start + count);
}
