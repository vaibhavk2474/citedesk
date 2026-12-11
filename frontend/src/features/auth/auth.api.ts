import { fetchJson } from "@/lib/api/api-client";

export type UserProfile = { id: string; email: string; displayName: string | null };
export type AuthSession = { user: UserProfile; accessToken: string };
export type Credentials = { email: string; password: string };

const authPath = "/api/v1/auth";
const authHeaders = { "X-CiteDesk-Auth": "1" };

export function parseProfileResponse(data: unknown): UserProfile | undefined {
  if (typeof data !== "object" || !data || !("user" in data)) return;
  const user = data.user;
  if (typeof user !== "object" || !user || !("id" in user) || typeof user.id !== "string"
    || !("email" in user) || typeof user.email !== "string"
    || !("displayName" in user) || (user.displayName !== null && typeof user.displayName !== "string")) return;
  return { id: user.id, email: user.email, displayName: user.displayName };
}

function parseSession(data: unknown): AuthSession | undefined {
  const user = parseProfileResponse(data);
  if (user && typeof data === "object" && data && "accessToken" in data && typeof data.accessToken === "string") {
    return { user, accessToken: data.accessToken };
  }
}

export function authenticate(action: "sign-in" | "sign-up", input: Credentials & { displayName?: string }) {
  return fetchJson(`${authPath}/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(15_000),
  }, parseSession);
}

export function refreshAccount() {
  return fetchJson(`${authPath}/refresh`, {
    method: "POST",
    credentials: "same-origin",
    headers: authHeaders,
    signal: AbortSignal.timeout(15_000),
  }, parseSession);
}

export function logoutAccount() {
  return fetchJson(`${authPath}/logout`, {
    method: "POST",
    credentials: "same-origin",
    headers: authHeaders,
    signal: AbortSignal.timeout(15_000),
  }, () => true);
}
