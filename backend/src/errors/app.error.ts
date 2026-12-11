type AppErrorOptions = ErrorOptions & {
  documentId?: string;
  logContext?: Readonly<Record<string, string | number | undefined>>;
};

export class AppError extends Error {
  readonly documentId?: string;
  readonly logContext?: AppErrorOptions["logContext"];

  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string,
    options?: AppErrorOptions,
  ) {
    super(message, options);
    this.name = "AppError";
    this.documentId = options?.documentId;
    this.logContext = options?.logContext;
  }
}
