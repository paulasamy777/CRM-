import "server-only";
import { ApiError } from "@/lib/api/errors";

export const signedOut = () => new ApiError(401, "signed_out", "Please sign in again.");
export const forbidden = (message = "You do not have access to this.") => new ApiError(403, "forbidden", message);
export const invalid = (message: string, fields: Record<string, string> = {}) => new ApiError(422, "invalid", message, fields);
export const tooMany = (seconds: number) => new ApiError(429, "too_many", "Too many tries. Wait a few minutes, then try again.", {}, seconds);
