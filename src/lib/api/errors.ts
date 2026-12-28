const FALLBACK = "Something went wrong. Please try again.";

/** Any failed call. `message` is safe to show, `code` is for logic only (SRS 7.3). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    /** Seconds to wait, from Retry-After on a 429. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;

/** Text for a person. Anything unexpected gets a plain message, never internals (UX-03). */
export const getErrorMessage = (error: unknown): string => (isApiError(error) && error.message) || FALLBACK;

export async function toApiError(response: Response): Promise<ApiError> {
  const wait = Number(response.headers.get("Retry-After"));
  const retryAfter = Number.isFinite(wait) && wait > 0 ? wait : null;
  try {
    const { error } = (await response.json()) as { error?: { code?: string; message?: string; fields?: Record<string, string> } };
    if (error?.message) return new ApiError(response.status, error.code ?? "unknown", error.message, error.fields, retryAfter);
  } catch {
    // Not JSON. Use the plain message below.
  }
  return new ApiError(response.status, "unknown", FALLBACK, {}, retryAfter);
}
