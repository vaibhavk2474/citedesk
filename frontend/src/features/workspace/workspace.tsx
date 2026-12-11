"use client";

import { useRef, useState } from "react";
import { ChatPanel } from "@/features/chat/chat-panel";
import { getSampleChatResponse, sampleConversations } from "@/features/chat/chat.samples";
import type { ChatRequest } from "@/features/chat/chat.types";
import { DocumentSidebar } from "@/features/documents/document-sidebar";
import { sampleDocuments } from "@/features/documents/document.samples";
import type { WorkspaceDocument } from "@/features/documents/document.types";

export function Workspace() {
  const [documents, setDocuments] = useState(sampleDocuments);
  const [selectedId, setSelectedId] = useState(sampleDocuments[0].id);
  const [conversations, setConversations] = useState(sampleConversations);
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
      id: `ff200000-0000-4000-8000-${String(number).padStart(12, "0")}`,
      filename: `Sample Upload ${number}.pdf`,
      status: "ready",
    };
    setDocuments((current) => [newDocument, ...current]);
    selectDocument(newDocument.id);
  }

  function askQuestion(request: ChatRequest) {
    const response = getSampleChatResponse(request);
    setConversations((current) => {
      const previous = current[request.documentId] ?? [];
      return {
        ...current,
        [request.documentId]: [...previous, { id: previous.length + 1, request, response }],
      };
    });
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

      <div className={`min-h-0 min-w-0 flex-1 ${mobileOpen ? "hidden md:block" : ""}`}>
        {selectedDocument && (
          <ChatPanel
            document={selectedDocument}
            key={selectedDocument.id}
            onAsk={askQuestion}
            turns={conversations[selectedDocument.id] ?? []}
          />
        )}
      </div>
    </div>
  );
}
