const STATUS_CODE_MAP = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  408: "REQUEST_TIMEOUT",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  422: "UNPROCESSABLE_ENTITY",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  502: "BAD_GATEWAY",
  503: "SERVICE_UNAVAILABLE",
  504: "GATEWAY_TIMEOUT",
  507: "INSUFFICIENT_STORAGE",
};

export function statusToErrorCode(status) {
  if (typeof status === "number" && status > 0) {
    return STATUS_CODE_MAP[status] || `HTTP_${status}`;
  }
  return "LITEBASE_ERROR";
}

export class LitebaseError extends Error {
  /**
   * @param {string} message
   * @param {number | { status?: number, code?: string, body?: unknown, cause?: unknown }} [statusOrOptions]
   * @param {unknown} [body]
   * @param {string} [code]
   */
  constructor(message, statusOrOptions = 0, body = null, code) {
    let status = 0;
    let resolvedBody = body;
    let resolvedCode = code;
    let cause;

    if (statusOrOptions && typeof statusOrOptions === "object") {
      status = typeof statusOrOptions.status === "number" ? statusOrOptions.status : 0;
      resolvedBody = statusOrOptions.body !== undefined ? statusOrOptions.body : null;
      resolvedCode = statusOrOptions.code;
      cause = statusOrOptions.cause;
    } else if (typeof statusOrOptions === "number") {
      status = statusOrOptions;
    }

    super(message, cause !== undefined ? { cause } : undefined);
    this.name = "LitebaseError";
    this.status = status;
    this.code = resolvedCode || statusToErrorCode(status);
    this.body = resolvedBody;
    if (cause !== undefined && this.cause === undefined) {
      this.cause = cause;
    }
  }
}
