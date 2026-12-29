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

/** The backend checks it against the one it stored with the session. */
function readCsrfToken(): string {
  const entry = document.cookie.split("; ").find((cookie) => cookie.startsWith("tripit_csrf="));
  return entry ? decodeURIComponent(entry.slice("tripit_csrf=".length)) : "";
}

/** One call to the staff API on this host. The session cookie is HttpOnly and never reaches this code. */
async function send<A>(path: string, options: Omit<Options<z.ZodType>, "schema">, read: (response: Response) => Promise<A>): Promise<A> {
  const method = options.method ?? "GET";
  const isUpload = options.body instanceof FormData;
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined && !isUpload) headers.set("Content-Type", "application/json");
  if (method !== "GET") headers.set("X-CSRF-Token", readCsrfToken());
  if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

  const timeout = AbortSignal.timeout(isUpload ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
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
    return await read(response);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // The caller moved on, for example to another filter. TanStack Query ignores this one.
    if (options.signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError(504, "timeout", "This took too long. Please try again.");
    throw new ApiError(503, "network", "We could not reach TripIt. Check your connection and try again.");
  }
}

/** A file that the app keeps itself, such as the trip sheet for a day without signal. */
export const requestFile = (path: string, signal?: AbortSignal): Promise<Blob> => send(path, { signal }, (response) => response.blob());

export async function request<T extends z.ZodType>(path: string, options: Options<T>): Promise<z.infer<T>> {
  const json = await send(path, options, async (response) => (response.status === 204 ? undefined : ((await response.json()) as unknown)));
  const parsed = options.schema.safeParse(json);
  // The response does not match the contract. Its content is private, so nothing is logged.
  if (!parsed.success) throw new ApiError(502, "invalid_response", "Something went wrong. Please try again.");
  return parsed.data;
}
