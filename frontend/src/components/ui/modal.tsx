"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

type ModalProps = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
};

export function Modal({ title, children, onClose, closeDisabled }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = dialog.ownerDocument.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected && trigger.getClientRects().length > 0) {
        trigger.focus();
      }
    };
  }, []);

  return (
    <dialog
      aria-labelledby={titleId}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault();
        if (!closeDisabled) onClose();
      }}
      ref={dialogRef}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
        <h2 className="pt-1 text-lg font-semibold tracking-tight wrap-anywhere" id={titleId}>{title}</h2>
        <button
          aria-label="Close dialog"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-xl leading-none text-muted enabled:cursor-pointer enabled:hover:bg-workspace focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
          disabled={closeDisabled}
          onClick={onClose}
          type="button"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </dialog>
  );
}
