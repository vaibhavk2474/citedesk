import { ChatCitations } from "./chat-citations";
import type { ChatTurn } from "./chat.types";

const replyClass = "rounded-2xl rounded-tr-sm border border-line bg-surface px-3.5 py-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap sm:px-4 sm:text-base";

type ChatTurnViewProps = {
  turn: ChatTurn;
  pending: boolean;
  onRetry: (turn: ChatTurn) => void;
};

export function ChatTurnView({ turn, pending, onRetry }: ChatTurnViewProps) {
  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <article className="max-w-[88%] self-start sm:max-w-[70%]">
        <p className="mb-1 pl-1 text-xs font-semibold text-muted">You</p>
        <p className="rounded-2xl rounded-tl-sm bg-brand/10 px-3.5 py-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap sm:px-4 sm:text-base">
          {turn.request.question}
        </p>
      </article>
      <article className="w-fit max-w-[92%] space-y-2 self-end sm:max-w-[80%]">
        <p className="pr-1 text-right text-xs font-semibold text-muted">CiteDesk</p>
        {turn.state === "pending" && <p className={`${replyClass} text-muted`}>Finding evidence…</p>}
        {turn.state === "failed" && (
          <div className={replyClass}>
            <p className="text-error">{turn.error}</p>
            <button
              className="mt-2 min-h-10 rounded-lg px-2.5 text-sm font-semibold text-brand enabled:cursor-pointer enabled:hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:text-muted"
              disabled={pending}
              onClick={() => onRetry(turn)}
              type="button"
            >
              Retry
            </button>
          </div>
        )}
        {turn.state === "complete" && (
          <>
            <p className={replyClass}>
              {turn.response.status === "answered" ? turn.response.answer : turn.response.message}
            </p>
            {turn.response.citations.length > 0 && <ChatCitations citations={turn.response.citations} />}
          </>
        )}
      </article>
    </div>
  );
}
