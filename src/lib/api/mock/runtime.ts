import { ApiError } from "../errors";
import { IS_MIXED } from "../../env";
import { PAGE_SIZE, type ListParams, type Page } from "../list";
import { currentMockUserId } from "./cookie";

/**
 * Open any page in mock mode with ?mock=slow, empty, error or forbidden to see that state.
 * `?mock=conflict` makes the next saves answer "changed by someone else".
 */
type Scenario = "slow" | "empty" | "error" | "forbidden" | "conflict";

const scenario = () => (typeof window === "undefined" ? null : (new URLSearchParams(window.location.search).get("mock") as Scenario | null));

export const isEmptyScenario = () => scenario() === "empty";

const inTests = process.env.NODE_ENV === "test";

/** Runs a mock endpoint with the delay and the failures a real one has. */
export async function respond<T>(work: () => T, options: { write?: boolean; /** Works without a session. */ open?: boolean; signal?: AbortSignal } = {}): Promise<T> {
  const current = scenario();
  if (!inTests) await new Promise((resolve) => setTimeout(resolve, current === "slow" ? 4_000 : options.write ? 450 : 200));
  options.signal?.throwIfAborted();
  // In mixed mode the real session is in a cookie that this code cannot see.
  if (!inTests && !IS_MIXED && !options.open && !currentMockUserId()) throw new ApiError(401, "signed_out", "Please sign in again.");
  if (current === "error" && !options.write) throw new ApiError(500, "server_error", "The server had a problem. Please try again.");
  if (current === "forbidden") throw new ApiError(403, "forbidden", "You do not have access to this.");
  if (current === "conflict" && options.write) {
    throw new ApiError(409, "conflict", "Someone else changed this a moment ago. Load the latest version, then try again.");
  }
  // A copy, so a screen can never change the stored data by accident.
  return structuredClone(work());
}

export const notFound = (what: string) => new ApiError(404, "not_found", `We could not find ${what}.`);
export const invalid = (message: string, fields: Record<string, string> = {}) => new ApiError(422, "invalid", message, fields);
export const conflict = (message: string) => new ApiError(409, "conflict", message);

export function mustFind<T extends { id: string }>(rows: T[], id: string, what: string): T {
  const row = rows.find((item) => item.id === id);
  if (!row) throw notFound(what);
  return row;
}

type Comparable = string | number | null | undefined | boolean;

interface ListConfig<T> {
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
  let rows = isEmptyScenario() ? [] : all;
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
