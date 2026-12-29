import { describe, expect, it } from "vitest";
import { db } from "./api/mock/db";
import { blankTrip } from "./api/mock/db/trips";
import { missingIn } from "./tripCheck";

describe("missingIn", () => {
  it("passes every trip that is on the site", () => {
    for (const trip of db().trips.filter((item) => item.status === "published")) expect([trip.id, missingIn(trip)]).toEqual([trip.id, []]);
  });
  it("lists what a new draft needs, by section", () => {
    const missing = missingIn(blankTrip("trp-x", { name: "Siwa", destination: "Siwa", startDate: "2027-03-01", endDate: "2027-03-03" }));
    expect([...new Set(missing.map((item) => item.section))]).toEqual(["basics", "itinerary", "pricing", "visibility"]);
  });
});
