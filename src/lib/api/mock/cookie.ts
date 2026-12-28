/** Holds the id of the signed-in mock user. Mock mode only: the real session cookie is HttpOnly. */
export const MOCK_SESSION_COOKIE = "tripit_mock_user";

export function currentMockUserId(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const id = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${MOCK_SESSION_COOKIE}=`))
    ?.split("=")[1];
  return id || undefined;
}
