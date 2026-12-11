type AppErrorOptions = ErrorOptions & {
  documentId?: string;
};

export class AppError extends Error {
  readonly documentId?: string;

  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string,
    options?: AppErrorOptions,
  ) {
    super(message, options);
    this.name = "AppError";
    this.documentId = options?.documentId;
  }
}
