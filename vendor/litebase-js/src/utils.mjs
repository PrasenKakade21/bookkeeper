import { LitebaseError } from "./errors.mjs";

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

export function normalizeBaseUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    throw new LitebaseError("litebase-js: url (or baseUrl) is required", {
      code: "VALIDATION_ERROR",
    });
  }
  return url.trim().replace(/\/+$/, "");
}

export function encodeSegment(seg, label = "segment") {
  if (typeof seg !== "string" && typeof seg !== "number") {
    throw new LitebaseError(`litebase-js: ${label} must be a non-empty string`, {
      code: "VALIDATION_ERROR",
    });
  }
  const s = String(seg);
  if (!s || s === "." || s === ".." || s.includes("/") || s.includes("\\") || CONTROL_CHAR_RE.test(s)) {
    throw new LitebaseError(`litebase-js: invalid ${label} "${s}"`, {
      code: "VALIDATION_ERROR",
    });
  }
  return encodeURIComponent(s);
}

export function encodePath(p) {
  if (typeof p !== "string" || !p) {
    throw new LitebaseError("litebase-js: path must be a non-empty string", {
      code: "VALIDATION_ERROR",
    });
  }
  const trimmed = p.replace(/^\/+/, "");
  if (!trimmed) {
    throw new LitebaseError("litebase-js: path must not be empty", {
      code: "VALIDATION_ERROR",
    });
  }
  const parts = trimmed.split("/");
  const encoded = [];
  for (const part of parts) {
    if (!part || part === "." || part === ".." || part.includes("\\") || CONTROL_CHAR_RE.test(part)) {
      throw new LitebaseError(`litebase-js: invalid path segment "${part}" in "${p}"`, {
        code: "VALIDATION_ERROR",
      });
    }
    encoded.push(encodeURIComponent(part));
  }
  return encoded.join("/");
}

export function toNonNegInt(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.trunc(n));
}

export function pickRequestOptions(opts) {
  if (!opts || typeof opts !== "object") return {};
  const { signal, timeoutMs, retries, retryDelayMs, retryNonIdempotent, userToken, headers } = opts;
  return { signal, timeoutMs, retries, retryDelayMs, retryNonIdempotent, userToken, headers };
}

// True in a browser main thread. Used to pick safe defaults: a browser client
// belongs to one user, a server-side client is usually shared by many.
export function isBrowserEnvironment() {
  return typeof window !== "undefined";
}

export function buildQueryString(params) {
  if (!params || typeof params !== "object") return "";
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    qs.set(key, String(value));
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export function isRetryableStatus(status) {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

export function parseRetryAfterMs(headerValue) {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

export function sleep(ms, signal) {
  if (signal?.aborted) {
    return Promise.reject(
      new LitebaseError("Request aborted", { code: "ABORTED", cause: signal.reason })
    );
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new LitebaseError("Request aborted", { code: "ABORTED", cause: signal?.reason }));
    };
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

export function createAttemptSignal(timeoutMs, externalSignal) {
  const hasTimeout = typeof timeoutMs === "number" && Number.isFinite(timeoutMs) && timeoutMs > 0;
  if (!hasTimeout && !externalSignal) {
    return {
      signal: undefined,
      didTimeout: () => false,
      releaseTimer: () => {},
      cleanup: () => {},
    };
  }

  const controller = new AbortController();
  let timedOut = false;
  let timer = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  if (hasTimeout && !controller.signal.aborted) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  }

  const releaseTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    // Stops the timeout but leaves the caller's AbortSignal attached, for
    // responses whose body is read by the caller after request() returns.
    releaseTimer,
    cleanup: () => {
      releaseTimer();
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}
