/**
 * Errors that are safe to show to the client (NFR-15). Anything that is NOT an
 * ApiError is treated as an internal failure and returned as a generic 500.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const E = {
  badRequest: (message: string, details?: unknown) =>
    new ApiError(400, "bad_request", message, details),
  validation: (details: unknown) =>
    new ApiError(400, "validation_error", "Some fields are invalid.", details),
  unauthorized: (message = "Please sign in to continue.") =>
    new ApiError(401, "unauthorized", message),
  invalidCredentials: () =>
    new ApiError(
      401,
      "invalid_credentials",
      "Wrong email/phone or password.",
    ),
  forbidden: (message = "You don't have access to this.") =>
    new ApiError(403, "forbidden", message),
  notFound: (message = "Not found.") => new ApiError(404, "not_found", message),
  conflict: (code: string, message: string, details?: unknown) =>
    new ApiError(409, code, message, details),
  unprocessable: (code: string, message: string, details?: unknown) =>
    new ApiError(422, code, message, details),
  tooMany: (message = "Too many attempts. Please try again later.", retryAfterSec?: number) =>
    new ApiError(429, "rate_limited", message, retryAfterSec ? { retryAfterSec } : undefined),
  unavailable: (code: string, message: string) =>
    new ApiError(503, code, message),
};
