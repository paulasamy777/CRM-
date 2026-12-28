import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { commandForKey, filterCommands, visibleActions, visiblePages } from "./commands";

const all = [...visiblePages(PERMISSIONS), ...visibleActions(PERMISSIONS)];

describe("commands", () => {
  it("opens pages with G and a letter, and New trip with N", () => {
    expect(commandForKey(all, "r", true)?.label).toBe("Requests");
    expect(commandForKey(all, "i", true)?.label).toBe("ID review");
    expect(commandForKey(all, "n", false)?.label).toBe("New trip");
    expect(commandForKey(all, "r", false)).toBeUndefined();
  });

  it("offers only what the person may do", () => {
    expect(visibleActions(["trips.view", "bookings.view"])).toEqual([]);
    expect(commandForKey([...visiblePages(["today.view"]), ...visibleActions(["today.view"])], "r", true)).toBeUndefined();
  });

  it("matches every typed word", () => {
    expect(filterCommands(all, "new tr").map((item) => item.label)).toEqual(["New trip"]);
    expect(filterCommands(all, "zzz")).toEqual([]);
  });
});
