import "server-only";
import { ApiError } from "@/lib/api/errors";

export const signedOut = () => new ApiError(401, "signed_out", "Please sign in again.");
export const forbidden = (message = "You do not have access to this.") => new ApiError(403, "forbidden", message);
export const notFound = (what: string) => new ApiError(404, "not_found", `We could not find ${what}.`);
export const conflict = () => new ApiError(409, "conflict", "Someone else changed this a moment ago. Load the latest version, then try again.");
export const invalid = (message: string, fields: Record<string, string> = {}) => new ApiError(422, "invalid", message, fields);
export const tooMany = (seconds: number) => new ApiError(429, "too_many", "Too many tries. Wait a few minutes, then try again.", {}, seconds);
