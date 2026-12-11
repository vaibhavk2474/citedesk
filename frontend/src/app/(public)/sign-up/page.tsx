import type { Metadata } from "next";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = {
  title: "Create an account | CiteDesk",
};

export default function SignUpPage() {
  return <AccountForm action="sign-up" />;
}
