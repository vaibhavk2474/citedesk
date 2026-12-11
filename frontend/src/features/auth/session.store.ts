import { ApiError, requestJson } from "@/lib/api/api-client";
import {
  type AuthSession, authenticate, type Credentials, logoutAccount, parseProfileResponse, refreshAccount, type UserProfile,
} from "./auth.api";

type SessionState =
  | { status: "loading" | "signed-out" }
  | { status: "error"; message: string }
  | { status: "signed-in"; user: UserProfile };

const initialState: SessionState = { status: "loading" };
const sessionChannel = "citedesk-auth-session";
let state: SessionState = initialState;
let session: AuthSession | undefined;
let revision = 0;
let refreshInFlight: Promise<AuthSession> | undefined;
const listeners = new Set<() => void>();

function publish(next: SessionState) {
  state = next;
  for (const listener of listeners) listener();
}

function rememberSession(next: AuthSession) {
  session = next;
  publish({ status: "signed-in", user: next.user });
}

function resetSession(status: "loading" | "signed-out") {
  revision++;
  session = undefined;
  refreshInFlight = undefined;
  publish(status === "loading" ? initialState : { status: "signed-out" });
}

async function withSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request(sessionChannel, operation) : operation();
}

function notifyOtherTabs(message: "signed-in" | "signed-out") {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(sessionChannel);
  channel.postMessage(message);
  channel.close();
}

export function listenForSessionChanges() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(sessionChannel);
  channel.onmessage = (event) => {
    if (event.data === "signed-out") resetSession("signed-out");
    if (event.data === "signed-in") {
      resetSession("loading");
      void restoreSession();
    }
  };
  return () => channel.close();
}

export function subscribeToSession(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const getSessionState = () => state;
export const getInitialSessionState = () => initialState;

export async function startSession(action: "sign-in" | "sign-up", input: Credentials & { displayName?: string }) {
  await withSessionLock(async () => {
    const next = await authenticate(action, input);
    revision++;
    refreshInFlight = undefined;
    rememberSession(next);
    notifyOtherTabs("signed-in");
  });
}

export async function endSession() {
  await withSessionLock(async () => {
    await logoutAccount();
    resetSession("signed-out");
    notifyOtherTabs("signed-out");
  });
}

async function refreshWithRetry() {
  try {
    return await refreshAccount();
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "refresh_in_progress") throw error;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return refreshAccount();
  }
}

function sessionExpired() {
  return new ApiError("Sign in to continue.", 401, "session_expired");
}

function refreshSession(): Promise<AuthSession> {
  if (refreshInFlight) return refreshInFlight;
  const requestedRevision = revision;
  const pending = withSessionLock(async () => {
    if (requestedRevision !== revision) throw sessionExpired();
    try {
      const next = await refreshWithRetry();
      if (requestedRevision !== revision) throw sessionExpired();
      rememberSession(next);
      return next;
    } catch (error) {
      if (requestedRevision === revision && error instanceof ApiError && error.status === 401) {
        resetSession("signed-out");
      }
      throw error;
    }
  }).finally(() => {
    if (refreshInFlight === pending) refreshInFlight = undefined;
  });
  refreshInFlight = pending;
  return pending;
}

export async function restoreSession() {
  if (session) return;
  const requestedRevision = revision;
  publish(initialState);
  try {
    await refreshSession();
  } catch (error) {
    if (requestedRevision === revision) {
      publish({ status: "error", message: error instanceof Error ? error.message : "Could not check your session." });
    }
  }
}

export async function authorizedRequest<T>(
  path: string,
  options: RequestInit,
  parse: (data: unknown) => T | undefined,
): Promise<T> {
  const current = session;
  if (!current) throw sessionExpired();
  function send(accessToken: string) {
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    return requestJson(path, { ...options, headers }, parse);
  }
  try {
    return await send(current.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "session_expired" || options.signal?.aborted) throw error;
    if (!session || session.user.id !== current.user.id) throw sessionExpired();
    const active = session.accessToken === current.accessToken ? await refreshSession() : session;
    // The cookie can now belong to a different account after a sign-in in another tab.
    if (active.user.id !== current.user.id || options.signal?.aborted) throw sessionExpired();
    return send(active.accessToken);
  }
}

export async function saveDisplayName(displayName: string) {
  const user = await authorizedRequest("/api/v1/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName }),
    signal: AbortSignal.timeout(15_000),
  }, parseProfileResponse);
  if (session?.user.id === user.id) rememberSession({ ...session, user });
}
