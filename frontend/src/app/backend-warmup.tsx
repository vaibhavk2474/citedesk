"use client";

import { useEffect, useState } from "react";

const failureMessage = "Backend warm-up request failed. The backend may be down or unreachable.";

export function BackendWarmup() {
	const [showError, setShowError] = useState(false);

	useEffect(() => {
		const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

		if (!apiBaseUrl) return;

		const controller = new AbortController();
		const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(75_000)]);

		async function warmUpBackend() {
			try {
				const response = await fetch(`${apiBaseUrl}/health`, {
					cache: "no-store",
					credentials: "omit",
					signal,
				});

				if (!response.ok) {
					throw new Error(`Health check returned HTTP ${response.status}.`);
				}

				const health: unknown = await response.json();
				if (typeof health !== "object" || health === null || !("status" in health) || health.status !== "ok" || !("service" in health) || health.service !== "citedesk-backend") {
					throw new Error("Unexpected health check response.");
				}
				console.log("Backend warm-up request succeeded.");
			} catch (error: unknown) {
				if (controller.signal.aborted) return;

				console.warn(failureMessage, error);
				setShowError(true);
			}
		}

		void warmUpBackend();

		return () => controller.abort();
	}, []);

	useEffect(() => {
		if (!showError) return;

		const timer = window.setTimeout(() => setShowError(false), 5_000);
		return () => window.clearTimeout(timer);
	}, [showError]);

	if (!showError) return null;
	return (
		<div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 sm:left-auto sm:max-w-sm">
			<p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink shadow-lg">{failureMessage}</p>
		</div>
	);
}
