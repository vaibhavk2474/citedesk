import type { Metadata } from "next";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = {
  title: "Forgot password | CiteDesk",
};

export default function ForgotPasswordPage() {
  return <AccountForm action="forgot-password" />;
}
