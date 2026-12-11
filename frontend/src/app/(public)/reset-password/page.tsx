import type { Metadata } from "next";
import { AccountForm } from "@/features/auth/account-form";

export const metadata: Metadata = {
  title: "Reset password | CiteDesk",
};

export default function ResetPasswordPage() {
  return <AccountForm action="reset-password" />;
}
