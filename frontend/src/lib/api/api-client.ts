const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
const apiBaseUrl = configuredApiBaseUrl
  ? configuredApiBaseUrl.replace(/\/+$/, "")
  : process.env.NODE_ENV === "development" ? "http://localhost:5000" : undefined;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: string,
    public readonly documentId?: string,
  ) {
    super(message);
  }
}

export async function requestJson<T>(
  path: string,
  options: RequestInit,
  parse: (data: unknown) => T | undefined,
): Promise<T> {
  if (apiBaseUrl === undefined) {
    throw new ApiError("The API URL is missing. Set NEXT_PUBLIC_API_BASE_URL and rebuild the frontend.");
  }

  return fetchJson(`${apiBaseUrl}${path}`, options, parse);
}

export async function fetchJson<T>(
  url: string,
  options: RequestInit,
  parse: (data: unknown) => T | undefined,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new ApiError(options.signal?.aborted
      ? "The request timed out before Express confirmed the result."
      : "Could not reach Express or the connection was interrupted.");
  }

  const data: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const details = typeof data === "object" && data !== null
      ? data as Record<string, unknown>
      : undefined;
    throw new ApiError(
      typeof details?.error === "string" ? details.error : `Express returned HTTP ${response.status}.`,
      response.status,
      typeof details?.code === "string" ? details.code : undefined,
      typeof details?.documentId === "string" ? details.documentId : undefined,
    );
  }

  const result = parse(data);
  if (!result) throw new ApiError("Express returned an unexpected response.");
  return result;
}
