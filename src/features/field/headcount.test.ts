import { expect, it } from "vitest";
import type { Scan } from "@/lib/api/schemas/field";
import { onBoard, stopsOf } from "./headcount";

const scan = (bookingId: string, minute: number, changes: Partial<Scan> = {}): Scan => ({ id: `${bookingId}-${minute}`, bookingId, stop: "Going", present: true, at: `2027-03-13T06:${String(minute).padStart(2, "0")}:00.000Z`, ...changes });

it("counts the latest scan of each traveller at one stop", () => {
  const scans = [scan("a", 5, { present: false }), scan("a", 1), scan("b", 2), scan("c", 3, { stop: "Lunch" })];
  expect([...onBoard(scans, "Going")]).toEqual(["b"]);
  expect([...onBoard([...scans, scan("a", 9)], "Going")]).toEqual(["a", "b"]);
});

it("lists the usual stops first", () => {
  expect(stopsOf([scan("a", 3, { stop: "Lunch" })], ["Museum", "Lunch"])).toEqual(["Going", "Coming back", "Lunch", "Museum"]);
});
