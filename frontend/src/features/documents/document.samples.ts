import type { WorkspaceDocument } from "./document.types";

export const sampleDocuments: readonly WorkspaceDocument[] = [
  { id: "employee-handbook", filename: "Employee Handbook.pdf", status: "ready" },
  { id: "shipping-rates", filename: "Shipping Rates 2026.pdf", status: "ready" },
  { id: "expense-policy", filename: "Travel and Expense Policy.pdf", status: "ready" },
  { id: "vendor-renewals", filename: "Vendor Contract Renewal and Compliance Schedule.pdf", status: "processing" },
  { id: "benefits-overview", filename: "Benefits Overview.pdf", status: "ready" },
  { id: "service-agreement", filename: "Service Level Agreement.pdf", status: "failed" },
  { id: "onboarding-guide", filename: "New Starter Guide.pdf", status: "ready" },
  { id: "security-manual", filename: "Information Security Manual.pdf", status: "ready" },
  { id: "returns-policy", filename: "Returns Policy.pdf", status: "ready" },
  { id: "maintenance-checklist", filename: "Equipment Maintenance Checklist.pdf", status: "ready" },
];
