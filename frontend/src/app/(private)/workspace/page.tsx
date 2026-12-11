import type { Metadata } from "next";
import { Workspace } from "@/features/workspace/workspace";

export const metadata: Metadata = {
  title: "Workspace | CiteDesk",
};

export default function WorkspacePage() {
  return <Workspace />;
}
