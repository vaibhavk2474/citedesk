import { useCallback, useEffect, useRef, useState } from "react";
import { getDocuments } from "./document.api";
import { type DocumentListEntry, hasPendingReplacement } from "./document.types";

type DocumentListState = {
  rows: readonly DocumentListEntry[];
  seenIds: ReadonlySet<string>;
  loading: boolean;
  error?: string;
};

export function useDocumentList() {
  const [state, setState] = useState<DocumentListState>({ rows: [], seenIds: new Set(), loading: true });
  const activeRequest = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  const load = useCallback((showLoading: boolean) => {
    if (!mounted.current) return;
    if (!showLoading && activeRequest.current) return;

    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;

    if (showLoading) setState((current) => ({ ...current, loading: true, error: undefined }));
    getDocuments(controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) {
          setState((current) => ({
            rows,
            seenIds: new Set([...current.seenIds, ...rows.map(({ documentId }) => documentId)]),
            loading: false,
          }));
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          ...current,
          loading: false,
          error: error instanceof Error ? error.message : "Documents could not be loaded.",
        }));
      },
    ).finally(() => {
      if (activeRequest.current === controller) activeRequest.current = null;
    });
  }, []);

  const reload = useCallback(() => load(true), [load]);
  const shouldPoll = state.rows.some(({ status, deletionScheduled, replacement }) =>
    status === "uploading" || status === "queued" || status === "processing" || deletionScheduled
    || hasPendingReplacement(replacement),
  );

  useEffect(() => {
    mounted.current = true;
    reload();
    return () => {
      mounted.current = false;
      activeRequest.current?.abort();
    };
  }, [reload]);

  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => load(false), 2_500);
    return () => window.clearInterval(timer);
  }, [load, shouldPoll]);

  function markDeleting(documentId: string) {
    activeRequest.current?.abort();
    setState((current) => ({
      ...current,
      rows: current.rows.map((row) => row.documentId === documentId ? { ...row, status: "deleting" } : row),
      loading: false,
    }));
  }

  function remove(documentId: string) {
    activeRequest.current?.abort();
    setState((current) => ({
      ...current,
      rows: current.rows.filter((row) => row.documentId !== documentId),
      seenIds: new Set([...current.seenIds, documentId]),
      loading: false,
    }));
  }

  return { ...state, reload, markDeleting, remove };
}
