import type { FormEvent, KeyboardEvent } from "react";
import { useId, useRef, useState } from "react";
import type { WorkspaceDocument } from "@/features/documents/document.types";
import type { ChatRequest } from "./chat.types";

const maxQuestionLength = 2_000;

type ChatComposerProps = {
  document: WorkspaceDocument;
  onAsk: (request: ChatRequest) => void;
};

export function ChatComposer({ document, onAsk }: ChatComposerProps) {
  const [question, setQuestion] = useState("");
  const questionId = useId();
  const sourceId = useId();
  const input = useRef<HTMLTextAreaElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || trimmed.length > maxQuestionLength) return;

    onAsk({ documentId: document.id, question: trimmed });
    setQuestion("");
    input.current?.focus();
  }

  function handleQuestionKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;

    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <form
      className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm focus-within:border-brand"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 border-b border-line bg-brand/5 px-3.5 py-2.5 text-sm sm:px-4" id={sourceId}>
        <span className="text-muted">Answering from{" "}</span>
        <span className="min-w-0 font-semibold wrap-anywhere text-brand">{document.filename}</span>
      </div>
      <div className="flex items-end gap-2 px-2.5 py-2.5 sm:gap-3 sm:px-3">
        <label className="sr-only" htmlFor={questionId}>Question about this PDF</label>
        <textarea
          aria-describedby={sourceId}
          className="min-h-11 min-w-0 flex-1 resize-none rounded-lg px-2 py-2 text-base leading-normal text-ink outline-none placeholder:text-muted"
          enterKeyHint="send"
          id={questionId}
          maxLength={maxQuestionLength}
          onChange={(event) => setQuestion(event.currentTarget.value)}
          onKeyDown={handleQuestionKey}
          placeholder="Ask a question about this PDF…"
          ref={input}
          rows={2}
          value={question}
        />
        <button
          className="min-h-11 shrink-0 rounded-xl bg-action px-4 text-sm font-semibold text-action-ink transition-colors enabled:cursor-pointer enabled:hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-workspace disabled:text-muted"
          disabled={!question.trim()}
          type="submit"
        >
          Send
        </button>
      </div>
    </form>
  );
}
