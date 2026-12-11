import type { FormEvent, KeyboardEvent } from "react";
import { useId, useRef, useState } from "react";
import type { WorkspaceDocument } from "@/features/documents/document.types";
import type { ChatRequest } from "./chat.types";
import { maxQuestionLength, validateQuestion } from "./chat.validation";

type ChatComposerProps = {
  document?: WorkspaceDocument;
  pending: boolean;
  onAsk: (request: ChatRequest) => boolean;
};

export function ChatComposer({ document, pending, onAsk }: ChatComposerProps) {
  const [question, setQuestion] = useState("");
  const questionId = useId();
  const sourceId = useId();
  const errorId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const documentId = document?.status === "ready" ? document.documentId : undefined;
  const trimmed = validateQuestion(question);
  const tooLong = question.trim().length > maxQuestionLength;
  const canSend = Boolean(documentId && trimmed && !pending);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!documentId || !trimmed || pending) return;

    if (onAsk({ documentId, question: trimmed })) {
      setQuestion("");
      input.current?.focus();
    }
  }

  function handleQuestionKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;

    event.preventDefault();
    if (canSend) event.currentTarget.form?.requestSubmit();
  }

  return (
    <form
      className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm focus-within:border-brand"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 border-b border-line bg-brand/5 px-3.5 py-2.5 text-sm sm:px-4" id={sourceId}>
        {documentId && document ? (
          <>
            <span className="text-muted">Answering from{" "}</span>
            <span className="min-w-0 font-semibold wrap-anywhere text-brand">{document.filename}</span>
          </>
        ) : (
          <span className="text-muted">Select a ready PDF to ask a question.</span>
        )}
      </div>
      <div className="flex items-end gap-2 px-2.5 py-2.5 sm:gap-3 sm:px-3">
        <label className="sr-only" htmlFor={questionId}>Question about this PDF</label>
        <textarea
          aria-describedby={tooLong ? `${sourceId} ${errorId}` : sourceId}
          aria-invalid={tooLong || undefined}
          className="min-h-11 min-w-0 flex-1 resize-none rounded-lg px-2 py-2 text-base leading-normal text-ink outline-none placeholder:text-muted"
          disabled={!documentId}
          enterKeyHint="send"
          id={questionId}
          onChange={(event) => setQuestion(event.currentTarget.value)}
          onKeyDown={handleQuestionKey}
          placeholder="Ask a question about this PDF…"
          ref={input}
          rows={2}
          value={question}
        />
        <button
          className="min-h-11 shrink-0 rounded-xl bg-action px-4 text-sm font-semibold text-action-ink transition-colors enabled:cursor-pointer enabled:hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-workspace disabled:text-muted"
          disabled={!canSend}
          type="submit"
        >
          Send
        </button>
      </div>
      {tooLong && (
        <p className="px-4 pb-3 text-sm text-error" id={errorId}>
          Use 2,000 characters or fewer.
        </p>
      )}
    </form>
  );
}
