import { expect, it } from "vitest";
import { isActive, visibleNav } from "./nav";

it("hides items without permission, and empty groups", () => {
  const groups = visibleNav(["today.view", "logistics.view"]);
  expect(groups.map((g) => g.label)).toEqual(["Daily work", "Trips"]);
  expect(groups[1].items.map((i) => i.label)).toEqual(["Buses", "Rooms"]);
});

it("marks the section of a deeper page", () => {
  expect(isActive("/payments", "/payments/cancellations")).toBe(true);
  expect(isActive("/trips", "/trips-old")).toBe(false);
});
