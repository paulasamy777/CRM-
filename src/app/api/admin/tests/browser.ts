/// <reference types="vite/client" />
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, expect, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { pool } from "@/server/db";
import { start } from "@/server/start";

export const url = process.env.TEST_DATABASE_URL;
export const PASSWORD = "a-demo-password";
export const ADMIN = "admin@example.com";
export const STAFF = "staff@example.com";
export const MANAGER = "manager@example.com";

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

/** Every route file, with its path as a pattern: "./team/[id]/route.ts" answers "/team/usr-1". */
const ROUTES = Object.entries(import.meta.glob<Record<string, Handler>>("../**/route.ts", { eager: true }))
  .map(([file, handlers]) => ({ pattern: new RegExp(`^${file.replace(/^\.\./, "").replace(/\/route\.ts$/, "").replace(/\[(\w+)\]/g, "(?<$1>[^/]+)")}$`), handlers }))
  // A fixed path comes before one with an id in it, as in Next.js.
  .sort((a, b) => a.pattern.source.split("(?<").length - b.pattern.source.split("(?<").length);

/** The cookies of the browser that is calling now. */
let jar: Record<string, string> = {};
const cookies = () => Object.entries(jar).map(([name, value]) => `${name}=${value}`).join("; ");

/** Runs the real client of the CRM against the real routes, without a network. */
async function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("cookie", cookies());
  const request = new Request(`http://crm.test${path}`, { method: init.method, headers, body: init.body });
  const { pathname } = new URL(request.url);
  for (const { pattern, handlers } of ROUTES) {
    const match = pattern.exec(pathname.replace("/api/admin", ""));
    if (!match) continue;
    const response = await handlers[request.method](request, { params: Promise.resolve({ ...match.groups }) });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (value) jar[name] = value;
      else delete jar[name];
    }
    return response;
  }
  throw new Error(`No route for ${pathname}`);
}

/** Opens a new browser for this person. Keep the answer to come back to it later. */
export async function signInAs(email: string, password = PASSWORD) {
  jar = {};
  await api.session.signIn({ email, password });
  return { ...jar };
}
export const useBrowser = (cookiesOfBrowser: Record<string, string>) => {
  jar = { ...cookiesOfBrowser };
};
export const currentCookies = () => ({ ...jar });

export const failsWith = (status: number, message?: string) => expect.objectContaining({ status, ...(message ? { message } : {}) });

/** Points the client of the CRM at the real routes for this test file. */
export function connect() {
  beforeAll(() => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("DEMO_PASSWORD", PASSWORD);
    vi.stubEnv("UPLOADS_DIR", mkdtempSync(path.join(tmpdir(), "tripit-")));
    vi.stubGlobal("fetch", send);
    vi.stubGlobal("document", { get cookie() { return cookies(); } });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
}

/** A new database with the demo data before each test, and the Admin signed in. */
export function useRealApi() {
  connect();
  beforeEach(async () => {
    await pool().query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
    await start();
    await signInAs(ADMIN);
  });
}
