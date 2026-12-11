"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { startSession } from "./session.store";

type AccountAction = "sign-in" | "sign-up" | "forgot-password" | "reset-password";
type FieldName = "displayName" | "email" | "password" | "confirmPassword";
type AccountField = {
  name: FieldName;
  label: string;
  type: "text" | "email" | "password";
  autoComplete: "name" | "email" | "current-password" | "new-password";
};
type FieldErrors = Partial<Record<FieldName, string>>;

const emailField: AccountField = {
  name: "email",
  label: "Email address",
  type: "email",
  autoComplete: "email",
};
const newPasswordFields: AccountField[] = [
  { name: "password", label: "New password", type: "password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password" },
];
const accounts = {
  "sign-in": {
    title: "Sign in",
    description: "Open your workspace to chat with your PDFs.",
    fields: [
      emailField,
      { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
    ],
    actionLabel: "Sign in",
    footerText: "New to CiteDesk?",
    footerLink: { href: "/sign-up", label: "Create an account" },
  },
  "sign-up": {
    title: "Create an account",
    description: "Set up your CiteDesk workspace.",
    fields: [
      { name: "displayName", label: "Display name", type: "text", autoComplete: "name" },
      emailField,
      ...newPasswordFields,
    ],
    actionLabel: "Create account",
    footerText: "Already have an account?",
    footerLink: { href: "/sign-in", label: "Sign in" },
  },
  "forgot-password": {
    title: "Forgot your password?",
    description: "Enter your account email to request a reset link.",
    fields: [emailField],
    actionLabel: "Send reset link",
    footerLink: { href: "/sign-in", label: "Back to sign in" },
  },
  "reset-password": {
    title: "Reset your password",
    description: "Choose a new password for your CiteDesk account.",
    fields: newPasswordFields,
    actionLabel: "Reset password",
    footerLink: { href: "/sign-in", label: "Back to sign in" },
  },
} satisfies Record<AccountAction, {
  title: string;
  description: string;
  fields: AccountField[];
  actionLabel: string;
  footerText?: string;
  footerLink: { href: string; label: string };
}>;

const minPasswordLength = 10;
const linkClass = "rounded-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export function AccountForm({ action }: { action: AccountAction }) {
  const account = accounts[action];
  const router = useRouter();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showPreviewNotice, setShowPreviewNotice] = useState(false);
  const [isInteractive, setIsInteractive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [visiblePasswords, setVisiblePasswords] = useState<Partial<Record<FieldName, boolean>>>({});

  useEffect(() => {
    setIsInteractive(true);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setRequestError("");
    const form = event.currentTarget;
    const values = new FormData(form);
    const fieldErrors: FieldErrors = {};

    for (const field of account.fields) {
      const input = form.elements.namedItem(field.name);
      if (!(input instanceof HTMLInputElement)) continue;

      if (input.validity.valueMissing || (field.name === "displayName" && !input.value.trim())) {
        fieldErrors[field.name] = `Enter your ${field.label.toLowerCase()}.`;
      } else if (input.validity.typeMismatch) {
        fieldErrors[field.name] = "Enter a valid email address.";
      } else if (field.name === "password" && field.autoComplete === "new-password"
        && [...input.value].length < minPasswordLength) {
        fieldErrors.password = `Use at least ${minPasswordLength} characters.`;
      } else if (field.name === "password" && new TextEncoder().encode(input.value).length > 72) {
        fieldErrors.password = "Use a password of up to 72 UTF-8 bytes.";
      } else if (field.name === "confirmPassword" && input.value !== values.get("password")) {
        fieldErrors.confirmPassword = "The passwords do not match.";
      }
    }

    setErrors(fieldErrors);
    const firstInvalidField = account.fields.find(({ name }) => fieldErrors[name]);
    const firstInvalidInput = firstInvalidField && form.elements.namedItem(firstInvalidField.name);
    if (firstInvalidInput instanceof HTMLInputElement) {
      requestAnimationFrame(() => firstInvalidInput.focus());
    }
    if (firstInvalidField) return;
    if (action === "forgot-password" || action === "reset-password") {
      setShowPreviewNotice(true);
      return;
    }

    setSubmitting(true);
    try {
      const displayName = action === "sign-up" ? String(values.get("displayName") ?? "").trim() : undefined;
      await startSession(action, {
        email: String(values.get("email") ?? "").trim(),
        password: String(values.get("password") ?? ""),
        displayName,
      });
      router.replace("/workspace");
    } catch (failure) {
      setRequestError(failure instanceof Error ? failure.message : "Could not complete the request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{account.title}</h1>
        <p className="text-sm leading-relaxed text-muted">{account.description}</p>
      </div>

      <form className="space-y-5" method="post" noValidate onSubmit={handleSubmit}>
        {account.fields.map((field) => {
          const error = errors[field.name];
          const isPassword = field.type === "password";
          const isVisible = isPassword && visiblePasswords[field.name];
          const visibilityLabel = field.name === "confirmPassword" ? "password confirmation" : field.label.toLowerCase();
          const hint = field.name === "password" && field.autoComplete === "new-password"
            ? `Use at least ${minPasswordLength} characters.`
            : undefined;

          return (
            <div className="space-y-2" key={field.name}>
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <label className="text-sm font-medium" htmlFor={field.name}>{field.label}</label>
                {action === "sign-in" && field.name === "password" && (
                  <Link className={`text-sm ${linkClass}`} href="/forgot-password">
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <input
                  aria-describedby={error || hint ? `${field.name}-message` : undefined}
                  aria-invalid={error ? true : undefined}
                  autoComplete={field.autoComplete}
                  className={`h-12 w-full rounded-xl border bg-surface px-3.5 text-base text-ink outline-none transition-colors focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 ${error ? "border-error" : "border-line"} ${isPassword ? "pr-20 [&::-ms-reveal]:hidden" : ""}`}
                  id={field.name}
                  maxLength={field.name === "displayName" ? 80 : field.name === "email" ? 254 : undefined}
                  minLength={hint ? minPasswordLength : undefined}
                  name={field.name}
                  onChange={() => {
                    setShowPreviewNotice(false);
                    setRequestError("");
                  }}
                  required
                  type={isVisible ? "text" : field.type}
                />
                {isPassword && (
                  <button
                    aria-controls={field.name}
                    aria-label={`${isVisible ? "Hide" : "Show"} ${visibilityLabel}`}
                    className="absolute right-1 top-0.5 min-h-11 min-w-14 cursor-pointer rounded-lg px-2.5 text-sm font-semibold text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand"
                    onClick={() => setVisiblePasswords((current) => ({ ...current, [field.name]: !current[field.name] }))}
                    type="button"
                  >
                    {isVisible ? "Hide" : "Show"}
                  </button>
                )}
              </div>
              {(error || hint) && (
                <p className={`text-sm ${error ? "text-error" : "text-muted"}`} id={`${field.name}-message`}>
                  {error ?? hint}
                </p>
              )}
            </div>
          );
        })}

        <button
          className="min-h-12 w-full cursor-pointer rounded-xl bg-action px-4 py-2 text-sm font-semibold text-action-ink transition-colors hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed"
          disabled={!isInteractive || submitting}
          type="submit"
        >
          {submitting ? "Please wait…" : account.actionLabel}
        </button>
        {requestError && <p className="text-sm text-error" role="alert">{requestError}</p>}
        {showPreviewNotice && (
          <p className="rounded-xl border border-line bg-workspace px-4 py-3 text-sm text-muted" role="status">
            Password reset is not available yet.
          </p>
        )}
      </form>

      <p className="flex flex-wrap justify-center gap-x-1.5 gap-y-1 border-t border-line pt-5 text-center text-sm text-muted">
        {"footerText" in account && <span>{account.footerText}</span>}
        <Link className={linkClass} href={account.footerLink.href}>{account.footerLink.label}</Link>
      </p>
    </div>
  );
}
