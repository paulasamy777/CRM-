/// <reference types="vite/client" />
import { findRoute, type RouteFiles } from "../../admin/tests/browser";

const ROUTES = import.meta.glob("../**/route.ts", { eager: true }) as RouteFiles;

/** Calls the public API the way the website does: with a bearer token and no cookies. */
async function call<T>(method: string, path: string, options: { body?: unknown; token?: string; headers?: Record<string, string> } = {}): Promise<{ status: number; body: T }> {
  const isForm = options.body instanceof FormData;
  const request = new Request(`http://crm.test/api/v1${path}`, {
    method,
    headers: { ...(isForm || options.body === undefined ? {} : { "Content-Type": "application/json" }), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}), ...options.headers },
    body: isForm ? (options.body as FormData) : options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const { handler, params } = findRoute(ROUTES, new URL(request.url).pathname.replace("/api/v1", ""), method);
  const response = await handler(request, { params: Promise.resolve(params) });
  return { status: response.status, body: response.status === 204 ? (undefined as T) : ((await response.json()) as T) };
}

type Options = { token?: string; headers?: Record<string, string> };
export const website = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get: <T = any>(path: string, options?: Options) => call<T>("GET", path, options),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  post: <T = any>(path: string, body?: unknown, options?: Options) => call<T>("POST", path, { ...options, body }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  patch: <T = any>(path: string, body?: unknown, options?: Options) => call<T>("PATCH", path, { ...options, body }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  put: <T = any>(path: string, body?: unknown, options?: Options) => call<T>("PUT", path, { ...options, body }),
};
