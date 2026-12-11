import type { Metadata } from "next";
import { Workspace } from "@/features/workspace/workspace";

export const metadata: Metadata = {
  title: "Workspace | CiteDesk",
};

type WorkspacePageProps = {
  searchParams: Promise<{ userId?: string | string[] }>;
};

export default async function WorkspacePage({ searchParams }: WorkspacePageProps) {
  const { userId } = await searchParams;
  const selectedUserId = typeof userId === "string" ? userId : undefined;

  return <Workspace key={selectedUserId} userId={selectedUserId} />;
}
