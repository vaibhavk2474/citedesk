export type DocumentStatus = "ready" | "processing" | "failed";

export type WorkspaceDocument = {
  id: string;
  filename: string;
  status: DocumentStatus;
};
