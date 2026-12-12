import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { loadSavedTheme } from "@/lib/theme";
import "./globals.css";

import { BackendWarmup } from "./backend-warmup";

export const metadata: Metadata = {
	title: "CiteDesk",
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body>
				<Script id="citedesk-theme" strategy="beforeInteractive">
					{loadSavedTheme}
				</Script>
				<BackendWarmup />
				{children}
			</body>
		</html>
	);
}
