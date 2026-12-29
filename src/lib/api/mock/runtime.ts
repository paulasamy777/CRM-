import { ApiError } from "../errors";
import { IS_MIXED } from "../../env";
import type { ListParams, Page } from "../list";
import { listRows as filterRows, type ListConfig } from "../listRows";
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

/** The list endpoints, plus the empty state of the mock. */
export const listRows = <T>(all: T[], params?: ListParams, config?: ListConfig<T>): Page<T> => filterRows(isEmptyScenario() ? [] : all, params, config);
export { matches } from "../listRows";
