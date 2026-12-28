import { describe, expect, it } from "vitest";
import { moveColumn, resolveLayout } from "./layout";

const columns = [{ id: "name", locked: true }, { id: "a" }, { id: "b" }, { id: "c", hidden: true }];
const read = (layout: Parameters<typeof resolveLayout>[1]) => {
  const { ordered, hidden } = resolveLayout(columns, layout);
  return { order: ordered.map((column) => column.id).join(), hidden: [...hidden].join() };
};

describe("table layout", () => {
  it("uses the standard columns when nothing is saved", () => {
    expect(read(null)).toEqual({ order: "name,a,b,c", hidden: "c" });
  });
  it("keeps the saved order and choices, and the main column first and on", () => {
    expect(read({ order: ["b", "c", "name", "a"], hidden: ["a", "name"] })).toEqual({ order: "name,b,c,a", hidden: "a" });
  });
  it("survives columns that were removed or added since", () => {
    expect(read({ order: ["name", "old", "b"], hidden: ["old"] })).toEqual({ order: "name,b,a,c", hidden: "c" });
  });
  it("moves a column to the place of another", () => {
    expect(moveColumn(["name", "a", "b", "c"], "a", "c")).toEqual(["name", "b", "c", "a"]);
    expect(moveColumn(["name", "a", "b", "c"], "c", "a")).toEqual(["name", "c", "a", "b"]);
  });
});
