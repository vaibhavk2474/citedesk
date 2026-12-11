import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function HomePage() {
	const cookieStore = await cookies();
	const hasRefreshCookie =
		cookieStore.has("__Host-citedesk_refresh") ||
		cookieStore.has("citedesk_refresh");

	redirect(hasRefreshCookie ? "/workspace" : "/sign-in");
}
