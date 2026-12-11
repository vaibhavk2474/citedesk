"use client";

import { type FormEvent, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { useAccountSession } from "./session-gate";
import { endSession, saveDisplayName } from "./session.store";

const actionClass = "block min-h-10 w-full cursor-pointer rounded-lg px-3 text-left text-sm font-medium hover:bg-workspace focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-wait";

export function AccountMenu() {
  const session = useAccountSession();
  const menu = useRef<HTMLDetailsElement>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  if (session.status !== "signed-in") return null;

  const { email, displayName } = session.user;
  const initial = Array.from(displayName || email)[0]?.toUpperCase();

  async function logOut() {
    setLoggingOut(true);
    setError("");
    try {
      await endSession();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not log out.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      <details
        className="relative"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !menu.current?.open) return;
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }}
        ref={menu}
      >
        <summary
          aria-label="Account options"
          className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-brand/10 text-sm font-semibold text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden"
        >
          <span aria-hidden="true">{initial}</span>
        </summary>
        <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          <p className="truncate px-3 py-2 text-xs text-muted" title={email}>{email}</p>
          <button
            className={actionClass}
            onClick={() => {
              if (menu.current) {
                menu.current.open = false;
                menu.current.querySelector("summary")?.focus();
              }
              setShowProfile(true);
            }}
            type="button"
          >
            Profile
          </button>
          <button className={actionClass} disabled={loggingOut} onClick={() => void logOut()} type="button">
            {loggingOut ? "Logging out…" : "Log out"}
          </button>
          {error && <p className="px-3 py-2 text-sm text-error" role="alert">{error}</p>}
        </div>
      </details>
      {showProfile && <ProfileDialog email={email} displayName={displayName} onClose={() => setShowProfile(false)} />}
    </>
  );
}

function ProfileDialog({ email, displayName, onClose }: {
  email: string;
  displayName: string | null;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("displayName") ?? "").trim();
    if (!name) {
      setError("Enter a display name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveDisplayName(name);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} title="Profile">
      <form className="space-y-4" onSubmit={save}>
        <div className="space-y-1">
          <p className="text-sm font-medium">Email address</p>
          <p className="wrap-anywhere text-sm text-muted">{email}</p>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor="profile-display-name">Display name</label>
          <input
            className="h-11 w-full rounded-lg border border-line bg-surface px-3 focus-visible:outline-2 focus-visible:outline-brand"
            autoComplete="name"
            defaultValue={displayName ?? ""}
            id="profile-display-name"
            maxLength={80}
            name="displayName"
            required
          />
        </div>
        {error && <p className="text-sm text-error" role="alert">{error}</p>}
        <button className="min-h-11 cursor-pointer rounded-lg bg-action px-4 text-sm font-semibold text-action-ink disabled:cursor-wait" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save profile"}
        </button>
      </form>
    </Modal>
  );
}
