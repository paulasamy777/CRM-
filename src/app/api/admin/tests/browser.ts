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

export type RouteFiles = Record<string, Record<string, Handler>>;

/** Finds the route file for a path, as Next.js does: "./team/[id]/route.ts" answers "/team/usr-1", and a fixed name comes before one in brackets. */
export function findRoute(routes: RouteFiles, path: string, method: string): { handler: Handler; params: Record<string, string> } {
  const wanted = path.split("/").slice(1);
  const found = Object.entries(routes)
    .map(([file, handlers]) => ({ handlers, parts: file.split("/").slice(1, -1) }))
    .filter(({ parts }) => parts.length === wanted.length && parts.every((part, index) => part.startsWith("[") || part === wanted[index]))
    .toSorted((x, y) => (x.parts.findIndex((part) => part.startsWith("[")) + 1 || 99) < (y.parts.findIndex((part) => part.startsWith("[")) + 1 || 99) ? 1 : -1)[0];
  if (!found?.handlers[method]) throw new Error(`No route for ${method} ${path}`);
  return { handler: found.handlers[method], params: Object.fromEntries(found.parts.flatMap((part, index) => (part.startsWith("[") ? [[part.slice(1, -1), decodeURIComponent(wanted[index])]] : []))) };
}

const ROUTES = import.meta.glob("../**/route.ts", { eager: true }) as RouteFiles;

/** The cookies of the browser that is calling now. */
let jar: Record<string, string> = {};
const cookies = () => Object.entries(jar).map(([name, value]) => `${name}=${value}`).join("; ");

/** Runs the real client of the CRM against the real routes, without a network. */
async function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("cookie", cookies());
  const request = new Request(`http://crm.test${path}`, { method: init.method, headers, body: init.body });
  const { handler, params } = findRoute(ROUTES, new URL(request.url).pathname.replace("/api/admin", ""), request.method);
  const response = await handler(request, { params: Promise.resolve(params) });
  for (const cookie of response.headers.getSetCookie()) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
    if (value) jar[name] = value;
    else delete jar[name];
  }
  return response;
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
