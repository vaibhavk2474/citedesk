import type { WorkspaceDocument } from "./document.types";

const statuses = {
  uploading: { label: "Uploading", className: "text-muted" },
  queued: { label: "Queued for indexing", className: "text-muted" },
  ready: { label: "Ready", className: "text-brand" },
  processing: { label: "Indexing", className: "text-muted" },
  failed: { label: "Failed", className: "text-error" },
  deleting: { label: "Deletion pending", className: "text-muted" },
  unknown: { label: "Status unknown", className: "text-error" },
} as const;

const replacementLabels = {
  uploading: "Uploading replacement",
  queued: "Replacement queued",
  processing: "Indexing replacement",
  failed: "Replacement failed",
} as const;

export function DocumentStatus({ document }: { document: WorkspaceDocument }) {
  const { label, className } = statuses[document.status];

  return (
    <span className="block space-y-0.5">
      <span className={`flex items-center gap-1.5 text-xs ${className}`}>
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {label}
      </span>
      {document.replacement && (
        <span className={`block text-xs ${document.replacement.status === "failed" ? "text-error" : "text-muted"}`}>
          {replacementLabels[document.replacement.status]}
        </span>
      )}
    </span>
  );
}
