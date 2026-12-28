import type { z } from "zod";
import { ApiError, toApiError } from "./errors";

const TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 120_000;

interface Options<T extends z.ZodType> {
  schema: T;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON, or FormData for uploads. */
  body?: unknown;
  /** Every money write sends one, so a retry never pays twice. */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/** The backend stores a CSRF value with the session. The cookie name is to be confirmed (design Q13). */
function readCsrfToken(): string {
  const entry = document.cookie.split("; ").find((cookie) => cookie.startsWith("tripit_csrf="));
  return entry ? decodeURIComponent(entry.slice("tripit_csrf=".length)) : "";
}

/** One call to the staff API on this host. The session cookie is HttpOnly and never reaches this code. */
export async function request<T extends z.ZodType>(path: string, options: Options<T>): Promise<z.infer<T>> {
  const method = options.method ?? "GET";
  const isUpload = options.body instanceof FormData;
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined && !isUpload) headers.set("Content-Type", "application/json");
  if (method !== "GET") headers.set("X-CSRF-Token", readCsrfToken());
  if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

  const timeout = AbortSignal.timeout(isUpload ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
  let json: unknown;
  try {
    const response = await fetch(`/api/admin${path}`, {
      method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      body: isUpload ? (options.body as FormData) : options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
    if (!response.ok) throw await toApiError(response);
    json = response.status === 204 ? undefined : await response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // The caller moved on, for example to another filter. TanStack Query ignores this one.
    if (options.signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError(504, "timeout", "This took too long. Please try again.");
    throw new ApiError(503, "network", "We could not reach TripIt. Check your connection and try again.");
  }

  const parsed = options.schema.safeParse(json);
  // The response does not match the contract. Its content is private, so nothing is logged.
  if (!parsed.success) throw new ApiError(502, "invalid_response", "Something went wrong. Please try again.");
  return parsed.data;
}
