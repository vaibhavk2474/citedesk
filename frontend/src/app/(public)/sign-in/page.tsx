import type { Metadata } from "next";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = {
  title: "Sign in | CiteDesk",
};

export default function SignInPage() {
  return <AccountForm action="sign-in" />;
}
