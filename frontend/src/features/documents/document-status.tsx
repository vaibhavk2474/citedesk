import type { WorkspaceDocument } from "./document.types";

const statuses = {
  ready: { label: "Ready", className: "text-brand" },
  processing: { label: "Indexing", className: "text-muted" },
  failed: { label: "Failed", className: "text-error" },
  unknown: { label: "Status unknown", className: "text-error" },
} as const;

export function DocumentStatus({ document }: { document: WorkspaceDocument }) {
  const { label, className } = statuses[document.status];

  return (
    <span className={`flex items-center gap-1.5 text-xs ${className}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {document.status === "processing" && document.upload ? "Uploading and indexing…" : label}
    </span>
  );
}
