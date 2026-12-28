import type { SavedView } from "@/lib/api/schemas/saved-view";
import type { TableLayout, TablePreferences } from "@/lib/api/schemas/session";
import { usePreferences } from "@/lib/auth/usePreferences";
import { moveColumn, resolveLayout } from "./layout";
import type { DataColumn } from "./types";

const NOTHING: TablePreferences = { layout: null, widths: {} };

/**
 * Column order, visibility, widths and row height for one table. A saved view has its own
 * columns, so changing them there does not touch the person's standard columns.
 */
export function useTableLayout<T>(id: string, columns: readonly DataColumn<T>[], view: SavedView | undefined, saveView: (layout: TableLayout | null) => void) {
  const { preferences, save } = usePreferences();
  const own = preferences.tables[id] ?? NOTHING;
  const layout = view ? view.layout : own.layout;
  const { ordered, hidden } = resolveLayout(columns, layout);
  const order = ordered.map((column) => column.id);

  const saveOwn = (patch: Partial<TablePreferences>) => save({ tables: { [id]: { ...own, ...patch } } });
  const saveLayout = (next: TableLayout | null) => (view ? saveView(next) : saveOwn({ layout: next }));

  return {
    columns: ordered,
    hidden,
    layout,
    widths: own.widths,
    density: preferences.density,
    toggle: (column: string, on: boolean) => saveLayout({ order, hidden: on ? [...hidden].filter((item) => item !== column) : [...hidden, column] }),
    move: (from: string, to: string) => saveLayout({ order: moveColumn(order, from, to), hidden: [...hidden] }),
    setWidths: (widths: Record<string, number>) => saveOwn({ widths }),
    resetWidths: () => saveOwn({ widths: {} }),
    resetLayout: () => saveLayout(null),
    setDensity: (density: "comfortable" | "compact") => save({ density }),
  };
}
export type TableLayoutState = ReturnType<typeof useTableLayout>;
