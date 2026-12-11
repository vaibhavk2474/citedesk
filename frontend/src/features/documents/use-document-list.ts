import { useCallback, useEffect, useRef, useState } from "react";
import { getDocuments } from "./document.api";
import type { DocumentListEntry } from "./document.types";

type DocumentListState = {
  rows: readonly DocumentListEntry[];
  loading: boolean;
  error?: string;
};

export function useDocumentList(userId?: string) {
  const [state, setState] = useState<DocumentListState>({ rows: [], loading: Boolean(userId) });
  const activeRequest = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  const reload = useCallback(() => {
    if (!userId || !mounted.current) return;

    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;

    setState((current) => ({ rows: current.rows, loading: true }));
    getDocuments(userId, controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setState({ rows, loading: false });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          rows: current.rows,
          loading: false,
          error: error instanceof Error ? error.message : "Documents could not be loaded.",
        }));
      },
    );
  }, [userId]);

  useEffect(() => {
    mounted.current = true;
    reload();
    return () => {
      mounted.current = false;
      activeRequest.current?.abort();
    };
  }, [reload]);

  return { ...state, reload };
}
