import { useEffect, useRef } from "react";
import type { WorkspaceDocument } from "@/features/documents/document.types";
import { ChatCitations } from "./chat-citations";
import { ChatComposer } from "./chat-composer";
import type { ChatRequest, ChatTurn } from "./chat.types";

type ChatPanelProps = {
  document: WorkspaceDocument;
  turns: readonly ChatTurn[];
  onAsk: (request: ChatRequest) => void;
};

export function ChatPanel({ document, turns, onAsk }: ChatPanelProps) {
  const conversation = useRef<HTMLDivElement>(null);
  const initialTurnCount = useRef(turns.length);

  useEffect(() => {
    if (turns.length <= 1 && turns.length === initialTurnCount.current) return;
    const scrollArea = conversation.current;
    if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
  }, [turns.length]);

  return (
    <section aria-labelledby="chat-heading" className="flex h-full min-h-0 min-w-0 flex-col">
      <header className="shrink-0 border-b border-line px-4 py-3 sm:px-8">
        <h1 className="text-sm font-semibold text-muted" id="chat-heading">Sample chat</h1>
      </header>

      <div aria-label="Conversation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain" ref={conversation} role="log">
        <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col gap-5 px-3 py-4 sm:gap-6 sm:px-8 sm:py-8">
          {turns.length === 0 && (
            <div className="my-auto self-center py-6 text-center">
              <p className="text-lg font-semibold text-ink">Ask a question to start</p>
              <p className="mt-1 text-sm text-muted">Try the handbook or shipping rates to see sample citations.</p>
            </div>
          )}

          {turns.map(({ id, request, response }) => (
            <div className="flex flex-col gap-4 sm:gap-5" key={id}>
              <article className="max-w-[88%] self-start sm:max-w-[70%]">
                <p className="mb-1 pl-1 text-xs font-semibold text-muted">You</p>
                <p className="rounded-2xl rounded-tl-sm bg-brand/10 px-3.5 py-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap sm:px-4 sm:text-base">
                  {request.question}
                </p>
              </article>
              <article className="w-fit max-w-[92%] space-y-2 self-end sm:max-w-[80%]">
                <p className="pr-1 text-right text-xs font-semibold text-muted">CiteDesk</p>
                <p className="rounded-2xl rounded-tr-sm border border-line bg-surface px-3.5 py-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap sm:px-4 sm:text-base">
                  {response.status === "answered" ? response.answer : response.message}
                </p>
                {response.citations.length > 0 && <ChatCitations citations={response.citations} />}
              </article>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-5">
        <ChatComposer document={document} onAsk={onAsk} />
      </div>
    </section>
  );
}
