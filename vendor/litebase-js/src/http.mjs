import { LitebaseError, statusToErrorCode } from "./errors.mjs";
import {
  buildQueryString,
  createAttemptSignal,
  isRetryableStatus,
  parseRetryAfterMs,
  sleep,
  toNonNegInt,
} from "./utils.mjs";

function isFormDataBody(body) {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

// A streaming request body (WHATWG ReadableStream, Node.js Readable, or any
// other async iterable). Streams can be consumed only once, so they are never
// retried, and fetch requires `duplex: "half"` to send them.
function isStreamBody(body) {
  if (!body || typeof body !== "object") return false;
  if (typeof ReadableStream !== "undefined" && body instanceof ReadableStream) return true;
  if (isFormDataBody(body)) return false;
  if (typeof Blob !== "undefined" && body instanceof Blob) return false;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) return false;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return false;
  return typeof body[Symbol.asyncIterator] === "function";
}

// Normalise anything thrown by fetch() or by reading the response body into a
// LitebaseError, so callers only ever have to handle one error type.
function toTransportError(err, { timedOut, timeoutMs, signal }) {
  if (err instanceof LitebaseError) return err;
  if (timedOut) {
    return new LitebaseError(`Request timed out after ${timeoutMs}ms`, {
      status: 0,
      code: "TIMEOUT",
      cause: err,
    });
  }
  if (signal?.aborted || err?.name === "AbortError") {
    return new LitebaseError("Request aborted", {
      status: 0,
      code: "ABORTED",
      cause: err,
    });
  }
  return new LitebaseError(err?.message || "Network request failed", {
    status: 0,
    code: "NETWORK_ERROR",
    cause: err,
  });
}

function isRetryableTransportError(err) {
  return err.code === "TIMEOUT" || err.code === "NETWORK_ERROR";
}

function errorText(value) {
  if (typeof value === "string") return value;
  if (value === undefined || value === null || value === "") return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function createHttpTransport({
  baseUrl,
  fetch: customFetch,
  defaultHeaders = {},
  timeoutMs = 30000,
  retries = 0,
  retryDelayMs = 250,
  maxRetryDelayMs = 5000,
  getUserToken,
}) {
  const fetchFn = customFetch || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new LitebaseError("litebase-js: fetch implementation is not available", {
      code: "VALIDATION_ERROR",
    });
  }

  const defaultRetries = toNonNegInt(retries, 0);
  const defaultRetryDelay = toNonNegInt(retryDelayMs, 250);
  const defaultMaxRetryDelay = toNonNegInt(maxRetryDelayMs, 5000);

  async function request(
    path,
    {
      method = "GET",
      headers = {},
      query,
      body,
      rawBody = false,
      rawResponse = false,
      signal,
      timeoutMs: reqTimeoutMs,
      retries: reqRetries,
      retryDelayMs: reqRetryDelayMs,
      retryNonIdempotent = false,
      userToken,
      includeUserToken = false,
      omitDefaultAuth = false,
    } = {}
  ) {
    const effectiveTimeout = reqTimeoutMs !== undefined ? reqTimeoutMs : timeoutMs;
    const requestedRetries = reqRetries !== undefined ? toNonNegInt(reqRetries, 0) : defaultRetries;
    const upperMethod = String(method || "GET").toUpperCase();
    const isIdempotent =
      upperMethod === "GET" ||
      upperMethod === "HEAD" ||
      upperMethod === "OPTIONS" ||
      upperMethod === "PUT";
    const baseDelay = reqRetryDelayMs !== undefined ? toNonNegInt(reqRetryDelayMs, 250) : defaultRetryDelay;
    const backoffDelay = (attempt) => Math.min(defaultMaxRetryDelay, baseDelay * Math.pow(2, attempt));

    const hdrs = omitDefaultAuth ? { ...headers } : { ...defaultHeaders, ...headers };

    if (userToken) {
      hdrs["X-User-Token"] = userToken;
    } else if (includeUserToken && typeof getUserToken === "function") {
      const stored = getUserToken();
      if (stored) {
        hdrs["X-User-Token"] = stored;
      }
    }

    let payload = body;
    if (body !== undefined && !rawBody && !isFormDataBody(body)) {
      if (!hdrs["Content-Type"] && !hdrs["content-type"]) {
        hdrs["Content-Type"] = "application/json";
      }
      payload = JSON.stringify(body);
    }

    const streamBody = isStreamBody(payload);
    // A stream body is consumed by the first attempt and cannot be replayed.
    const maxRetries =
      !streamBody && (isIdempotent || retryNonIdempotent === true) ? requestedRetries : 0;

    const url = `${baseUrl}${path}${buildQueryString(query)}`;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (signal?.aborted) {
        throw new LitebaseError("Request aborted", {
          status: 0,
          code: "ABORTED",
          cause: signal.reason,
        });
      }

      const attemptSignal = createAttemptSignal(effectiveTimeout, signal);
      const describeFailure = (err) =>
        toTransportError(err, {
          timedOut: attemptSignal.didTimeout(),
          timeoutMs: effectiveTimeout,
          signal,
        });

      const init = {
        method,
        headers: hdrs,
        body: payload,
        signal: attemptSignal.signal,
      };
      if (streamBody) {
        init.duplex = "half";
      }

      let res;
      try {
        res = await fetchFn(url, init);
      } catch (err) {
        const transportErr = describeFailure(err);
        attemptSignal.cleanup();
        if (attempt < maxRetries && isRetryableTransportError(transportErr)) {
          await sleep(backoffDelay(attempt), signal);
          continue;
        }
        throw transportErr;
      }

      if (rawResponse && res.ok) {
        // The caller reads the body. The per-attempt timeout only covers the
        // time until response headers arrive, so stop the timer — but keep the
        // caller's AbortSignal wired to the request so the body download can
        // still be cancelled.
        attemptSignal.releaseTimer();
        return res;
      }

      // Read the body inside the timeout/abort window. A timeout, abort, or
      // connection reset while the body is streaming is reported (and retried)
      // exactly like one that happens before the headers arrive.
      let text = "";
      try {
        text = await res.text();
      } catch (err) {
        const transportErr = describeFailure(err);
        attemptSignal.cleanup();
        if (attempt < maxRetries && isRetryableTransportError(transportErr)) {
          await sleep(backoffDelay(attempt), signal);
          continue;
        }
        throw transportErr;
      }
      attemptSignal.cleanup();

      let parsed;
      let parsedOk = false;
      if (text) {
        try {
          parsed = JSON.parse(text);
          parsedOk = true;
        } catch {
          parsedOk = false;
        }
      }

      if (!res.ok) {
        let errBody;
        let errMsg;
        if (rawResponse) {
          const isObject = parsedOk && parsed && typeof parsed === "object";
          errBody = isObject ? parsed : text;
          errMsg = (isObject && errorText(parsed.error)) || text || `HTTP ${res.status}`;
        } else {
          errBody = text ? (parsedOk ? parsed : { raw: text }) : null;
          errMsg =
            (errBody && typeof errBody === "object" && (errorText(errBody.error) || errorText(errBody.message))) ||
            `HTTP ${res.status}`;
        }

        const httpErr = new LitebaseError(errMsg, {
          status: res.status,
          code: statusToErrorCode(res.status),
          body: errBody,
        });
        const retryAfterHeader = parseRetryAfterMs(res.headers?.get?.("retry-after"));
        if (retryAfterHeader !== null) httpErr.retryAfterMs = retryAfterHeader;

        if (attempt < maxRetries && isRetryableStatus(res.status)) {
          const retryAfter = parseRetryAfterMs(res.headers?.get?.("retry-after"));
          const delay = retryAfter !== null
            ? Math.min(defaultMaxRetryDelay, retryAfter)
            : backoffDelay(attempt);
          await sleep(delay, signal);
          continue;
        }
        throw httpErr;
      }

      if (!text) return null;
      return parsedOk ? parsed : { raw: text };
    }
  }

  return { request };
}
