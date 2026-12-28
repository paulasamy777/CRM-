import type { TableLayout } from "@/lib/api/schemas/session";

interface ColumnInfo {
  id: string;
  locked?: boolean;
  hidden?: boolean;
}

/**
 * The columns to show, in order. A saved layout can be older than the app, so unknown ids are
 * dropped and new columns go to the end with their standard setting. The locked column stays first.
 */
export function resolveLayout<C extends ColumnInfo>(columns: readonly C[], layout: TableLayout | null): { ordered: C[]; hidden: Set<string> } {
  const known = new Map(columns.map((column) => [column.id, column]));
  const order = (layout?.order ?? []).filter((id) => known.has(id));
  const rest = columns.map((column) => column.id).filter((id) => !order.includes(id));
  const ordered = [...order, ...rest].map((id) => known.get(id)!);
  ordered.sort((a, b) => Number(b.locked ?? false) - Number(a.locked ?? false));
  const hidden = new Set(
    columns
      .filter((column) => !column.locked && (layout && layout.order.includes(column.id) ? layout.hidden.includes(column.id) : column.hidden))
      .map((column) => column.id),
  );
  return { ordered, hidden };
}

export function moveColumn(order: readonly string[], from: string, to: string): string[] {
  const next = order.filter((id) => id !== from);
  const target = order.indexOf(to);
  next.splice(target, 0, from);
  return next;
}
