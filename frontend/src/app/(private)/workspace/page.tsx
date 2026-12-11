import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workspace | CiteDesk",
};

export default function WorkspacePage() {
  return (
    <h1 className="px-5 pt-8 text-2xl font-semibold tracking-tight sm:px-8">
      Workspace
    </h1>
  );
}
