import { describe, expect, it } from "vitest";
import { FEATURES, togglePermission } from "./features";
import { PERMISSIONS } from "./permissions";

describe("role matrix", () => {
  it("shows every permission exactly once", () => {
    const keys = FEATURES.flatMap(({ features }) => features.flatMap(({ toggles }) => toggles.map(({ key }) => key)));
    expect(keys.toSorted()).toEqual([...PERMISSIONS].toSorted());
  });
  it("brings what a permission needs", () => expect(togglePermission([], "payments.refund", true)).toEqual(["payments.refund", "payments.view"]));
  it("takes away what cannot stay alone", () => expect(togglePermission(["payments.view", "payments.record", "payments.refund", "today.view"], "payments.view", false)).toEqual(["today.view"]));
  it("keeps the rest when a detail goes", () => expect(togglePermission(["trips.view", "trips.manage"], "trips.manage", false)).toEqual(["trips.view"]));
});
