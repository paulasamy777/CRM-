import "server-only";
import { hash } from "@node-rs/argon2";

/** argon2id, with its own salt in the result. */
export const hashPassword = (password: string) => hash(password);
