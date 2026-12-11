"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import {
  getInitialSessionState, getSessionState, listenForSessionChanges, restoreSession, subscribeToSession,
} from "./session.store";

export function useAccountSession() {
  return useSyncExternalStore(subscribeToSession, getSessionState, getInitialSessionState);
}

export function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const session = useAccountSession();

  useEffect(() => {
    if (getSessionState().status === "loading") void restoreSession();
    return listenForSessionChanges();
  }, []);

  useEffect(() => {
    if (session.status === "signed-out") router.replace("/sign-in");
  }, [router, session.status]);

  if (session.status === "signed-in") {
    return <div className="contents" key={session.user.id}>{children}</div>;
  }
  if (session.status === "error") {
    return (
      <div className="mx-auto max-w-sm space-y-3 px-5 py-16 text-center">
        <p className="text-sm text-error" role="alert">{session.message}</p>
        <button className="min-h-10 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-brand/10" onClick={() => void restoreSession()} type="button">
          Retry
        </button>
      </div>
    );
  }
  return <p className="px-5 py-16 text-center text-sm text-muted" role="status">Checking your session…</p>;
}
