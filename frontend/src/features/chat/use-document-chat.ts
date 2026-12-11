import { useCallback, useEffect, useRef, useState } from "react";
import { askDocument } from "./chat.api";
import type { ChatRequest, ChatTurn } from "./chat.types";
import { validateQuestion } from "./chat.validation";

export function useDocumentChat() {
  const [conversations, setConversations] = useState<Record<string, ChatTurn[]>>({});
  const inFlight = useRef(new Map<string, AbortController>());
  const nextTurnId = useRef(1);

  useEffect(() => {
    const requests = inFlight.current;
    return () => {
      for (const controller of requests.values()) controller.abort();
      requests.clear();
    };
  }, []);

  function submit(request: ChatRequest, turnId?: number): boolean {
    const question = validateQuestion(request.question);
    const { documentId } = request;
    if (!documentId || !question || inFlight.current.has(documentId)) return false;

    const pendingTurn: ChatTurn = {
      id: turnId ?? nextTurnId.current++,
      request: { documentId, question },
      state: "pending",
    };
    const controller = new AbortController();
    inFlight.current.set(documentId, controller);

    setConversations((current) => {
      const thread = current[documentId] ?? [];
      return {
        ...current,
        [documentId]: turnId === undefined
          ? [...thread, pendingTurn]
          : thread.map((turn) => turn.id === turnId ? pendingTurn : turn),
      };
    });

    function finish(turn: ChatTurn) {
      if (controller.signal.aborted) return;
      inFlight.current.delete(documentId);
      setConversations((current) => ({
        ...current,
        [documentId]: current[documentId].map((entry) => entry.id === turn.id ? turn : entry),
      }));
    }

    askDocument(pendingTurn.request, controller.signal).then(
      (response) => finish({ ...pendingTurn, state: "complete", response }),
      (error: unknown) => finish({
        ...pendingTurn,
        state: "failed",
        error: error instanceof Error ? error.message : "The question could not be answered.",
      }),
    );

    return true;
  }

  function sendQuestion(request: ChatRequest) {
    return submit(request);
  }

  function retryQuestion(turn: ChatTurn) {
    if (turn.state === "failed") submit(turn.request, turn.id);
  }

  const discardConversation = useCallback((documentId: string) => {
    inFlight.current.get(documentId)?.abort();
    inFlight.current.delete(documentId);
    setConversations((current) => {
      const remaining = { ...current };
      delete remaining[documentId];
      return remaining;
    });
  }, []);

  return { conversations, sendQuestion, retryQuestion, discardConversation };
}
