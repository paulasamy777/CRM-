import { describe, expect, it } from "vitest";
import type { Board, BoardTraveller } from "./api/schemas/logistics";
import { pickSeats, toBlocks, warningsOf } from "./rooming";

const person = (id: string, friend: string | null, unitId: string | null, gender: "female" | "male" = "female"): BoardTraveller => ({ id, name: id, gender, grade: null, friend: friend ? { id: friend, name: friend } : null, unitId, seat: null });
const board = (travellers: BoardTraveller[]): Board => ({ tripId: "t", kind: "rooms", canEdit: true, travellers, units: [{ id: "r1", name: "101", capacity: 2 }, { id: "r2", name: "102", capacity: 2 }] });

describe("rooming", () => {
  it("keeps matched friends in one block, once", () => {
    expect(toBlocks([person("a", "c", null), person("b", null, null), person("c", "a", null), person("d", "x", null)]).map((block) => block.map((item) => item.id))).toEqual([["a", "c"], ["b"], ["d"]]);
  });
  it("warns about size, mixed rooms and split pairs", () => {
    const data = board([person("a", "b", "r1"), person("b", "a", "r2"), person("c", null, "r1", "male"), person("d", "e", "r1"), person("e", "d", null)]);
    expect(warningsOf(data, "r1")).toEqual({ over: 1, mixed: true, split: ["a and b"] });
    expect(warningsOf(data, "r2")).toEqual({ over: 0, mixed: false, split: ["b and a"] });
    expect(warningsOf({ ...data, kind: "buses" }, "r1").mixed).toBe(false);
  });
  it("seats people next to each other when it can", () => {
    expect(pickSeats(6, [1, 3], 2)).toEqual([4, 5]);
    expect(pickSeats(4, [1, 3], 2)).toEqual([2, 4]);
    expect(pickSeats(4, [1, 2, 3], 2)).toBeNull();
  });
});
