import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

export const newToken = () => randomBytes(32).toString("base64url");
/** Enough for a random 32-byte token. Passwords use argon2. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function sameToken(token: string, tokenHash: string): boolean {
  return timingSafeEqual(Buffer.from(hashToken(token)), Buffer.from(tokenHash));
}

export const hashPassword = (password: string) => hash(password);

let decoy: Promise<string> | undefined;

/** Takes as long for an unknown email as for a known one, so the time tells nothing. */
export async function checkPassword(password: string, passwordHash: string | null | undefined): Promise<boolean> {
  const matches = await verify(passwordHash ?? (await (decoy ??= hashPassword(newToken()))), password);
  return matches && Boolean(passwordHash);
}
