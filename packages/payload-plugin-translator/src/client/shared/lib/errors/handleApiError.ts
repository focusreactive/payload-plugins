import { FetchError } from "ofetch";
import type { ZodIssue } from "zod";

export class NextApiError extends Error {
  constructor(
    readonly message: string,
    readonly details?: ZodIssue[],
    readonly status?: number
  ) {
    super(message);
  }
}

const REFUSED = "You don't have permission to do this for this document.";

export const isRefusal = (error: unknown): boolean =>
  error instanceof NextApiError && error.status === 403;

type ApiErrorResponse = {
  message?: string;
  error?: string;
  details?: ZodIssue[];
};

export async function handleNextApiError<R>(callback: () => Promise<R>) {
  try {
    return await callback();
  } catch (e) {
    if (e instanceof FetchError && e.data) {
      const payload = e.data as ApiErrorResponse;
      const message = payload.message ?? payload.error ?? "Request failed";
      throw new NextApiError(
        e.statusCode === 403 && message === "Forbidden" ? REFUSED : message,
        payload.details,
        e.statusCode
      );
    }
    if (e instanceof Error) {
      throw new NextApiError(e.message);
    }
    throw new NextApiError("Unknown error");
  }
}
