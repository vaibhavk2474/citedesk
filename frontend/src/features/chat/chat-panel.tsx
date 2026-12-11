import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { WorkspaceDocument } from "@/features/documents/document.types";
import { ChatComposer } from "./chat-composer";
import { ChatTurnView } from "./chat-turn";
import type { ChatRequest, ChatTurn } from "./chat.types";

type ChatPanelProps = {
  document?: WorkspaceDocument;
  turns: readonly ChatTurn[];
  onAsk: (request: ChatRequest) => boolean;
  onRetry: (turn: ChatTurn) => void;
};

export function ChatPanel({ document, turns, onAsk, onRetry }: ChatPanelProps) {
  const conversation = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const pending = turns.some(({ state }) => state === "pending");
  const replacementNotice = document?.replacement
    ? document.replacement.status === "failed"
      ? "Replacement failed. Chat still uses the current PDF."
      : "Chat uses the current PDF while the replacement is being prepared."
    : document?.replacesDocumentId && turns.length === 0
      ? "Replacement ready. This chat uses the new PDF."
      : undefined;

  const scrollToLatest = useCallback(() => {
    const scrollArea = conversation.current;
    if (followLatest.current && scrollArea?.clientHeight) {
      scrollArea.scrollTop = scrollArea.scrollHeight;
    }
  }, []);

  useLayoutEffect(() => {
    if (turns.length > 0) scrollToLatest();
  }, [turns, scrollToLatest]);

  useEffect(() => {
    const scrollArea = conversation.current;
    if (!scrollArea) return;

    const observer = new ResizeObserver(scrollToLatest);
    observer.observe(scrollArea);
    return () => observer.disconnect();
  }, [scrollToLatest]);

  function trackScrollPosition() {
    const scrollArea = conversation.current;
    if (!scrollArea) return;

    const distanceFromBottom = scrollArea.scrollHeight - scrollArea.clientHeight - scrollArea.scrollTop;
    followLatest.current = distanceFromBottom <= 48;
  }

  function sendFromComposer(request: ChatRequest): boolean {
    const accepted = onAsk(request);
    if (accepted) followLatest.current = true;
    return accepted;
  }

  return (
    <section aria-labelledby="chat-heading" className="flex h-full min-h-0 min-w-0 flex-col">
      <header className="shrink-0 border-b border-line px-4 py-3 sm:px-8">
        <h1 className="text-sm font-semibold text-muted" id="chat-heading">Document chat</h1>
      </header>
      {replacementNotice && (
        <p className="shrink-0 border-b border-line bg-brand/5 px-4 py-2 text-sm text-muted sm:px-8" role="status">
          {replacementNotice}
        </p>
      )}

      <div
        aria-label="Conversation"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onScroll={trackScrollPosition}
        ref={conversation}
        role="log"
      >
        <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col gap-5 px-3 py-4 sm:gap-6 sm:px-8 sm:py-8">
          {turns.length === 0 && (
            <div className="my-auto self-center py-6 text-center">
              <p className="text-lg font-semibold text-ink">
                {document ? "Ask a question to start" : "Select a document to start"}
              </p>
            </div>
          )}

          {turns.map((turn) => (
            <ChatTurnView key={turn.id} onRetry={onRetry} pending={pending} turn={turn} />
          ))}
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-5">
        <ChatComposer document={document} onAsk={sendFromComposer} pending={pending} />
      </div>
    </section>
  );
}
