import { type FormEvent, useId, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { validatePdf } from "./document.api";

type DocumentUploadDialogProps = {
  uploading: boolean;
  onUpload: (file: File) => void | Promise<void>;
  onClose: () => void;
  replacementFor?: string;
};

export function DocumentUploadDialog({ uploading, onUpload, onClose, replacementFor }: DocumentUploadDialogProps) {
  const fileId = useId();
  const helpId = useId();
  const errorId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [requestError, setRequestError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const notice = uploading ? "A PDF is uploading. You can keep using the workspace while it finishes." : undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validatePdf(file);
    if (problem) {
      setError(problem);
      return;
    }
    if (!file || notice || submitting) return;
    setSubmitting(true);
    setRequestError(undefined);
    try {
      await onUpload(file);
    } catch (failure) {
      setRequestError(failure instanceof Error ? failure.message : "Could not upload the PDF.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal closeDisabled={submitting} onClose={onClose} title={replacementFor ? "Replace PDF" : "Upload PDF"}>
      {notice ? (
        <p className="text-sm leading-relaxed text-muted" role="status">
          {notice}
        </p>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {replacementFor && (
            <p className="text-sm wrap-anywhere text-muted">
              Replacing <strong>{replacementFor}</strong>. Chat keeps using it until the new PDF is ready.
            </p>
          )}
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor={fileId}>Choose a PDF</label>
            <input
              accept=".pdf,application/pdf"
              aria-describedby={error ? `${helpId} ${errorId}` : helpId}
              aria-invalid={error ? true : undefined}
              className="block w-full cursor-pointer rounded-xl border border-line bg-workspace p-2 text-sm file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand/10 file:px-2.5 file:py-2 file:font-medium file:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              id={fileId}
              disabled={submitting}
              onChange={(event) => {
                const nextFile = event.currentTarget.files?.[0] ?? null;
                setFile(nextFile);
                setError(nextFile ? validatePdf(nextFile) : undefined);
                setRequestError(undefined);
              }}
              type="file"
            />
            <p className="text-xs text-muted" id={helpId}>One PDF, up to 10 MiB.</p>
            {error && <p className="text-sm text-error" id={errorId} role="alert">{error}</p>}
          </div>
          {requestError && <p className="text-sm text-error" role="alert">{requestError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              className="min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold text-muted hover:bg-workspace focus-visible:outline-2 focus-visible:outline-brand"
              onClick={onClose}
              disabled={submitting}
              type="button"
            >
              Cancel
            </button>
            <button
              className="min-h-11 rounded-xl bg-action px-4 text-sm font-semibold text-action-ink enabled:cursor-pointer enabled:hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-workspace disabled:text-muted"
              disabled={!file || Boolean(error) || submitting}
              type="submit"
            >
              {submitting ? "Uploading…" : replacementFor ? "Upload replacement" : "Upload"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
