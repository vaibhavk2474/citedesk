import { useId, useState } from "react";
import type { ChatCitation } from "./chat.types";

export function ChatCitations({ citations }: { citations: readonly ChatCitation[] }) {
  const listId = useId();
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="space-y-2">
      <button
        aria-controls={listId}
        aria-expanded={expanded}
        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        onClick={() => setExpanded((current) => !current)}
        type="button"
      >
        {expanded ? "Hide" : "View"} citations ({citations.length})
        <span aria-hidden="true" className={`size-1.5 border-r border-b border-current ${expanded ? "rotate-225" : "rotate-45"}`} />
      </button>

      <ul className="space-y-2" hidden={!expanded} id={listId}>
        {citations.map(({ chunkId, pageNumber, quote }) => (
          <li className="rounded-xl border border-line bg-surface px-4 py-3" key={`${chunkId}:${quote}`}>
            <p className="text-xs font-semibold text-brand">Page {pageNumber}</p>
            <blockquote className="mt-1 text-sm leading-relaxed wrap-break-word text-muted">{quote}</blockquote>
          </li>
        ))}
      </ul>
    </div>
  );
}
