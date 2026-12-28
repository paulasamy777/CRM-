// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ListParams } from "@/lib/api";
import { useSelection } from "./useSelection";

const row = (id: string) => ({ id });
const page1 = [row("a"), row("b")];
const page2 = [row("c")];
const start = () =>
  renderHook(({ rows, params }: { rows: { id: string }[]; params: ListParams }) => useSelection(rows, 3, params), {
    initialProps: { rows: page1, params: { page: 1 } as ListParams },
  });

describe("useSelection", () => {
  it("keeps rows across pages and offers everything once a page is full", () => {
    const { result, rerender } = start();
    act(() => result.current.toggleRow(page1[0], true));
    expect(result.current.pageState).toBe("indeterminate");
    act(() => result.current.togglePage(true));
    expect(result.current.canSelectAll).toBe(true);
    rerender({ rows: page2, params: { page: 2 } });
    expect(result.current.pageState).toBe(false);
    act(() => result.current.toggleRow(page2[0], true));
    expect(result.current.selection.target).toEqual({ ids: ["a", "b", "c"] });
  });

  it("sends the filter, not ids, for everything, and forgets it when the filter changes", () => {
    const { result, rerender } = start();
    rerender({ rows: page1, params: { view: "overdue", page: 1 } });
    act(() => result.current.togglePage(true));
    act(() => result.current.selectAll());
    expect(result.current.selection).toMatchObject({ count: 3, isAll: true, target: { filter: { view: "overdue" } } });
    rerender({ rows: page2, params: { view: "overdue", page: 2, sort: "due" } });
    expect(result.current.has("c")).toBe(true);
    rerender({ rows: page1, params: { page: 1 } });
    expect(result.current.selection.isAll).toBe(false);
  });

  it("leaves only the failed rows after a bulk action", () => {
    const { result } = start();
    act(() => result.current.togglePage(true));
    act(() => result.current.selection.keep(["b"]));
    expect(result.current.selection.target).toEqual({ ids: ["b"] });
  });
});
