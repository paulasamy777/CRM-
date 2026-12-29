import { PAGE_SIZE, type ListParams, type Page } from "./list";

type Comparable = string | number | null | undefined | boolean;

export interface ListConfig<T> {
  /** Text the search box looks through. */
  search?: (row: T) => (string | null | undefined)[];
  /** One test per filter name. A row passes when it matches any of the chosen values. */
  filters?: Record<string, (row: T, value: string) => boolean>;
  views?: Record<string, (row: T) => boolean>;
  sorts?: Record<string, (row: T) => Comparable>;
  defaultSort?: string;
  /** The date that `from` and `to` apply to. */
  date?: (row: T) => string | null;
  totals?: Record<string, (row: T) => number>;
}

const normalize = (text: string) => text.toLowerCase().replace(/[\s+-]/g, "");

/** Finds part of a name, code or phone. 01… and +20… find the same number. */
export function matches(q: string, texts: (string | null | undefined)[]): boolean {
  const needle = normalize(q);
  const local = needle.replace(/^0(?=1\d)/, "20");
  return texts.some((text) => text && (normalize(text).includes(needle) || normalize(text).includes(local)));
}

const TIME = /^\d{4}-\d\d-\d\dT/;

function compare(a: Comparable, b: Comparable): number {
  if (a === b) return 0;
  // Empty values go last.
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  // Times may carry different offsets, so they are compared as moments.
  if (typeof a === "string" && typeof b === "string" && TIME.test(a) && TIME.test(b)) return Date.parse(a) - Date.parse(b);
  return typeof a === "string" && typeof b === "string" ? a.localeCompare(b) : a < b ? -1 : 1;
}

/** Filters, sorts, counts and pages the way the list endpoints do. */
export function listRows<T>(all: T[], params: ListParams = {}, config: ListConfig<T> = {}): Page<T> {
  let rows = all;
  const { q, filters = {}, view, page = 1, pageSize = PAGE_SIZE, from, to } = params;

  if (q && config.search) rows = rows.filter((row) => matches(q, config.search!(row)));
  for (const [name, values] of Object.entries(filters)) {
    const test = config.filters?.[name];
    if (test && values.length) rows = rows.filter((row) => values.some((value) => test(row, value)));
  }
  if (config.date && (from || to)) {
    rows = rows.filter((row) => {
      const date = config.date!(row)?.slice(0, 10);
      return date !== undefined && (!from || date >= from) && (!to || date <= to);
    });
  }

  const viewCounts = config.views
    ? Object.fromEntries(Object.entries(config.views).map(([name, test]) => [name, rows.filter(test).length]))
    : undefined;
  const inView = view && config.views?.[view];
  if (inView) rows = rows.filter(inView);

  const sort = params.sort ?? config.defaultSort;
  if (sort) {
    const descending = sort.startsWith("-");
    const read = config.sorts?.[descending ? sort.slice(1) : sort];
    if (read) {
      rows = rows.toSorted((a, b) => {
        const [x, y] = [read(a), read(b)];
        const emptyLast = x === null || x === undefined || y === null || y === undefined;
        return compare(x, y) * (descending && !emptyLast ? -1 : 1);
      });
    }
  }

  const totals = config.totals
    ? Object.fromEntries(Object.entries(config.totals).map(([name, read]) => [name, rows.reduce((sum, row) => sum + read(row), 0)]))
    : undefined;
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize), rowCount: rows.length, viewCounts, totals };
}
