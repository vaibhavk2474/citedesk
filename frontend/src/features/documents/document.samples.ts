import type { WorkspaceDocument } from "./document.types";

export const sampleDocumentIds = {
  handbook: "ff100000-0000-4000-8000-000000000001",
  shipping: "ff100000-0000-4000-8000-000000000002",
} as const;

export const sampleDocuments: readonly WorkspaceDocument[] = [
  { id: sampleDocumentIds.handbook, filename: "Employee Handbook.pdf", status: "ready" },
  { id: sampleDocumentIds.shipping, filename: "Shipping Rates 2026.pdf", status: "ready" },
  { id: "ff100000-0000-4000-8000-000000000003", filename: "Travel and Expense Policy.pdf", status: "ready" },
  { id: "ff100000-0000-4000-8000-000000000004", filename: "Vendor Contract Renewal and Compliance Schedule.pdf", status: "processing" },
  { id: "ff100000-0000-4000-8000-000000000005", filename: "Benefits Overview.pdf", status: "ready" },
  { id: "ff100000-0000-4000-8000-000000000006", filename: "Service Level Agreement.pdf", status: "failed" },
  { id: "ff100000-0000-4000-8000-000000000007", filename: "New Starter Guide.pdf", status: "ready" },
  { id: "ff100000-0000-4000-8000-000000000008", filename: "Information Security Manual.pdf", status: "ready" },
  { id: "ff100000-0000-4000-8000-000000000009", filename: "Returns Policy.pdf", status: "ready" },
  { id: "ff100000-0000-4000-8000-000000000010", filename: "Equipment Maintenance Checklist.pdf", status: "ready" },
];
