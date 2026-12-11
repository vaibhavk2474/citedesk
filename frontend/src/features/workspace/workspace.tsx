"use client";

import { useRef, useState } from "react";
import { DocumentSidebar } from "@/features/documents/document-sidebar";
import { sampleDocuments } from "@/features/documents/document.samples";
import type { WorkspaceDocument } from "@/features/documents/document.types";

export function Workspace() {
  const [documents, setDocuments] = useState(sampleDocuments);
  const [selectedId, setSelectedId] = useState(sampleDocuments[0].id);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const nextSample = useRef(1);
  const selectedDocument = documents.find(({ id }) => id === selectedId);

  function selectDocument(id: string) {
    setSelectedId(id);
    const toggle = mobileToggle.current;
    if (mobileOpen && toggle?.getClientRects().length) toggle.focus();
    setMobileOpen(false);
  }

  function addSampleDocument() {
    const number = nextSample.current++;
    const newDocument: WorkspaceDocument = {
      id: `sample-upload-${number}`,
      filename: `Sample Upload ${number}.pdf`,
      status: "ready",
    };
    setDocuments((current) => [newDocument, ...current]);
    selectDocument(newDocument.id);
  }

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <div className="shrink-0 border-b border-line bg-surface px-4 py-2 md:hidden">
        <button
          aria-controls="document-sidebar"
          aria-expanded={mobileOpen}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          onClick={() => setMobileOpen((open) => !open)}
          ref={mobileToggle}
          type="button"
        >
          Documents
          <span aria-hidden="true" className={`size-1.5 border-r border-b border-current ${mobileOpen ? "rotate-225" : "rotate-45"}`} />
        </button>
      </div>

      <DocumentSidebar
        documents={documents}
        mobileOpen={mobileOpen}
        onSelect={selectDocument}
        onUploadPreview={addSampleDocument}
        selectedId={selectedId}
      />

      <section aria-label="Selected document" className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-muted">Selected document</p>
          <h1 aria-live="polite" className="text-xl font-semibold tracking-tight wrap-break-word sm:text-2xl">
            {selectedDocument?.filename ?? "Select a document"}
          </h1>
        </div>
      </section>
    </div>
  );
}
