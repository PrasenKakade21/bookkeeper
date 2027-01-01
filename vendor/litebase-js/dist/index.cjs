"use strict";

// litebase-js — Zero-dependency HTTP client SDK for Litebase
// Built from sdk/src/* — works in Node 18+, Bun, Deno, Cloudflare Workers, Vercel Edge, and Browsers.
// --- errors.mjs ---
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

function statusToErrorCode(status) {
  if (typeof status === "number" && status > 0) {
    return STATUS_CODE_MAP[status] || `HTTP_${status}`;
  }
  return "LITEBASE_ERROR";
}

class LitebaseError extends Error {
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

// --- utils.mjs ---
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

function normalizeBaseUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    throw new LitebaseError("litebase-js: url (or baseUrl) is required", {
      code: "VALIDATION_ERROR",
    });
  }
  return url.trim().replace(/\/+$/, "");
}

function encodeSegment(seg, label = "segment") {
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

function encodePath(p) {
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

function toNonNegInt(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.trunc(n));
}

function pickRequestOptions(opts) {
  if (!opts || typeof opts !== "object") return {};
  const { signal, timeoutMs, retries, retryDelayMs, retryNonIdempotent, userToken, headers } = opts;
  return { signal, timeoutMs, retries, retryDelayMs, retryNonIdempotent, userToken, headers };
}

// True in a browser main thread. Used to pick safe defaults: a browser client
// belongs to one user, a server-side client is usually shared by many.
function isBrowserEnvironment() {
  return typeof window !== "undefined";
}

function buildQueryString(params) {
  if (!params || typeof params !== "object") return "";
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    qs.set(key, String(value));
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

function isRetryableStatus(status) {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

function parseRetryAfterMs(headerValue) {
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

function sleep(ms, signal) {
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

function createAttemptSignal(timeoutMs, externalSignal) {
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

// --- http.mjs ---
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

function createHttpTransport({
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

// --- modules/sql.mjs ---
function normalizeRowMode(rowMode) {
  if (rowMode === undefined || rowMode === null) return undefined;
  if (rowMode !== "object" && rowMode !== "array") {
    throw new LitebaseError('litebase-js: rowMode must be "object" or "array"', {
      code: "VALIDATION_ERROR",
    });
  }
  return rowMode;
}

function createSqlModule(transport) {
  /**
   * Run one SQL statement.
   *
   * `opts.rowMode: "array"` asks the gateway to return each row as an array of
   * values in `columns` order instead of an object keyed by column name. Use it
   * whenever a query can return duplicate column names (joins), because object
   * rows can only keep one value per name. Gateways that predate `rowMode`
   * ignore it and keep returning objects.
   */
  async function sql(query, params = [], opts = {}) {
    const rowMode = normalizeRowMode(opts?.rowMode);
    const body = { sql: query, params };
    // "object" is the gateway default; only send the field when it changes
    // the response shape.
    if (rowMode === "array") body.rowMode = rowMode;
    return transport.request("/v1/sql", {
      method: "POST",
      body,
      includeUserToken: true,
      ...pickRequestOptions(opts),
    });
  }

  /**
   * Run statements atomically. `opts.rowMode` is the default for every
   * statement; a statement's own `rowMode` takes precedence.
   */
  async function batch(statements, opts = {}) {
    const rowMode = normalizeRowMode(opts?.rowMode);
    const stmts =
      rowMode === "array" && Array.isArray(statements)
        ? statements.map((stmt) =>
            stmt && typeof stmt === "object" && stmt.rowMode === undefined ? { ...stmt, rowMode } : stmt
          )
        : statements;
    return transport.request("/v1/batch", {
      method: "POST",
      body: { statements: stmts },
      includeUserToken: true,
      ...pickRequestOptions(opts),
    });
  }

  function drizzleProxy(opts = {}) {
    return async (query, params, method) => {
      // Drizzle maps results positionally, so ask for array rows: object rows
      // collapse duplicate column names (`SELECT users.id, posts.id ...`).
      const res = await sql(query, params, { ...opts, rowMode: "array" });
      const cols = res.columns || [];
      const rows = (res.rows || []).map((row) =>
        // Older gateways ignore rowMode and still return objects.
        Array.isArray(row) ? row : cols.map((c) => row[c])
      );
      if (method === "get") return { rows: rows[0] || [] };
      return { rows };
    };
  }

  return { sql, batch, drizzleProxy };
}

// --- modules/nosql.mjs ---
function createNoSQLModule(transport) {
  function listCollections(opts = {}) {
    return transport.request("/v1/nosql", pickRequestOptions(opts));
  }

  function collection(collectionName) {
    const col = encodeSegment(collectionName, "collection");

    return {
      name: String(collectionName),
      listCollections: (opts = {}) => listCollections(opts),
      insert: (doc, opts = {}) =>
        transport.request(`/v1/nosql/${col}`, {
          method: "POST",
          body: doc,
          ...pickRequestOptions(opts),
        }),
      upsert: (doc, opts = {}) =>
        transport.request(`/v1/nosql/${col}`, {
          method: "POST",
          body: doc,
          ...pickRequestOptions(opts),
        }),
      list: ({ limit = 50, offset = 0, ...opts } = {}) =>
        transport.request(`/v1/nosql/${col}`, {
          query: {
            limit: toNonNegInt(limit, 50),
            offset: toNonNegInt(offset, 0),
          },
          ...pickRequestOptions(opts),
        }),
      find: (filter = {}, { limit = 50, offset = 0, ...opts } = {}) =>
        transport.request(`/v1/nosql/${col}/find`, {
          method: "POST",
          body: {
            filter,
            limit: toNonNegInt(limit, 50),
            offset: toNonNegInt(offset, 0),
          },
          ...pickRequestOptions(opts),
        }),
      get: (id, opts = {}) =>
        transport.request(`/v1/nosql/${col}/${encodeSegment(id, "id")}`, pickRequestOptions(opts)),
      patch: (id, patchData, opts = {}) =>
        transport.request(`/v1/nosql/${col}/${encodeSegment(id, "id")}`, {
          method: "PATCH",
          body: patchData,
          ...pickRequestOptions(opts),
        }),
      delete: (id, opts = {}) =>
        transport.request(`/v1/nosql/${col}/${encodeSegment(id, "id")}`, {
          method: "DELETE",
          ...pickRequestOptions(opts),
        }),
    };
  }

  return { listCollections, collection };
}

// --- modules/redis.mjs ---
function createRedisModule(transport) {
  function command(args, opts = {}) {
    return transport
      .request("/v1/redis", {
        method: "POST",
        body: args,
        ...pickRequestOptions(opts),
      })
      .then((r) => r.result);
  }

  function cmd(...args) {
    return command(args);
  }

  return {
    cmd,
    command,

    // Connection
    ping: (message) => (message !== undefined ? command(["PING", message]) : command(["PING"])),

    // Strings
    get: (key) => command(["GET", key]),
    set: (key, value, optionsOrExSeconds) => {
      const args = ["SET", key, value];
      if (typeof optionsOrExSeconds === "number" && optionsOrExSeconds > 0) {
        args.push("EX", optionsOrExSeconds);
      } else if (optionsOrExSeconds && typeof optionsOrExSeconds === "object") {
        if (optionsOrExSeconds.ex !== undefined) args.push("EX", optionsOrExSeconds.ex);
        if (optionsOrExSeconds.px !== undefined) args.push("PX", optionsOrExSeconds.px);
        if (optionsOrExSeconds.nx) args.push("NX");
        if (optionsOrExSeconds.xx) args.push("XX");
      }
      return command(args);
    },
    setex: (key, seconds, value) => command(["SETEX", key, seconds, value]),
    psetex: (key, milliseconds, value) => command(["PSETEX", key, milliseconds, value]),
    getdel: (key) => command(["GETDEL", key]),
    incr: (key) => command(["INCR", key]),
    decr: (key) => command(["DECR", key]),
    incrby: (key, increment) => command(["INCRBY", key, increment]),
    decrby: (key, decrement) => command(["DECRBY", key, decrement]),
    append: (key, value) => command(["APPEND", key, value]),
    mget: (...keys) => command(["MGET", ...keys]),
    mset: (...entriesOrArgs) => {
      if (entriesOrArgs.length === 1 && entriesOrArgs[0] && typeof entriesOrArgs[0] === "object" && !Array.isArray(entriesOrArgs[0])) {
        const flat = [];
        for (const [k, v] of Object.entries(entriesOrArgs[0])) {
          flat.push(k, v);
        }
        return command(["MSET", ...flat]);
      }
      return command(["MSET", ...entriesOrArgs]);
    },

    // Keys
    del: (...keys) => command(["DEL", ...keys]),
    exists: (...keys) => command(["EXISTS", ...keys]),
    expire: (key, seconds) => command(["EXPIRE", key, seconds]),
    ttl: (key) => command(["TTL", key]),
    pttl: (key) => command(["PTTL", key]),

    // Hashes
    hset: (key, fieldOrMap, value) => {
      if (fieldOrMap && typeof fieldOrMap === "object" && !Array.isArray(fieldOrMap)) {
        const flat = [];
        for (const [f, v] of Object.entries(fieldOrMap)) {
          flat.push(f, v);
        }
        return command(["HSET", key, ...flat]);
      }
      return command(["HSET", key, fieldOrMap, value]);
    },
    hget: (key, field) => command(["HGET", key, field]),
    hgetall: (key) => command(["HGETALL", key]),
    hdel: (key, ...fields) => command(["HDEL", key, ...fields]),
    hincrby: (key, field, increment) => command(["HINCRBY", key, field, increment]),

    // Lists
    lpush: (key, ...values) => command(["LPUSH", key, ...values]),
    rpush: (key, ...values) => command(["RPUSH", key, ...values]),
    lpop: (key, count) => (count !== undefined ? command(["LPOP", key, count]) : command(["LPOP", key])),
    rpop: (key, count) => (count !== undefined ? command(["RPOP", key, count]) : command(["RPOP", key])),
    lrange: (key, start, stop) => command(["LRANGE", key, start, stop]),
    llen: (key) => command(["LLEN", key]),

    // Sets
    sadd: (key, ...members) => command(["SADD", key, ...members]),
    srem: (key, ...members) => command(["SREM", key, ...members]),
    smembers: (key) => command(["SMEMBERS", key]),
    sismember: (key, member) => command(["SISMEMBER", key, member]),

    // Sorted Sets
    zadd: (key, scoreOrEntries, member) => {
      if (Array.isArray(scoreOrEntries)) {
        const flat = [];
        for (const entry of scoreOrEntries) {
          flat.push(entry.score, entry.member);
        }
        return command(["ZADD", key, ...flat]);
      }
      return command(["ZADD", key, scoreOrEntries, member]);
    },
    zrange: (key, start, stop, { withScores = false } = {}) => {
      const args = ["ZRANGE", key, start, stop];
      if (withScores) args.push("WITHSCORES");
      return command(args);
    },
    zrem: (key, ...members) => command(["ZREM", key, ...members]),
    zscore: (key, member) => command(["ZSCORE", key, member]),
  };
}

// --- modules/auth.mjs ---
function createAuthModule(
  transport,
  { baseUrl, getUserToken, setUserToken, persistUserToken = true, refreshInFlight = new Map() }
) {
  function maybePersist(session) {
    if (persistUserToken && session && typeof session.token === "string" && session.token) {
      setUserToken(session.token);
    }
    return session;
  }

  // Refresh tokens are single-use: the gateway rotates them and treats a second
  // presentation of the same token as theft, revoking every session of the
  // user. Concurrent refresh() calls for the same token therefore share one
  // HTTP request. The map is shared with clients created by withUserToken().
  function refreshOnce(refreshToken, opts) {
    const key = typeof refreshToken === "string" && refreshToken ? refreshToken : null;
    if (key && refreshInFlight.has(key)) {
      return refreshInFlight.get(key);
    }
    const pending = transport.request("/v1/auth/refresh", {
      method: "POST",
      body: { refreshToken },
      ...pickRequestOptions(opts),
    });
    if (key) {
      refreshInFlight.set(key, pending);
      const release = () => {
        if (refreshInFlight.get(key) === pending) refreshInFlight.delete(key);
      };
      pending.then(release, release);
    }
    return pending;
  }

  return {
    getUserToken: () => getUserToken(),
    setUserToken: (token) => setUserToken(token || null),
    clearUserToken: () => setUserToken(null),

    sendOtp: (email, opts = {}) =>
      transport.request("/v1/auth/otp/send", {
        method: "POST",
        body: { email },
        ...pickRequestOptions(opts),
      }),

    verifyOtp: async (email, code, opts = {}) => {
      const session = await transport.request("/v1/auth/otp/verify", {
        method: "POST",
        body: { email, code },
        ...pickRequestOptions(opts),
      });
      return maybePersist(session);
    },

    signUp: async ({ email, password, name = "", redirectTo, sendConfirmation }, opts = {}) => {
      const body = { email, password, name };
      if (redirectTo !== undefined) body.redirectTo = redirectTo;
      if (sendConfirmation !== undefined) body.sendConfirmation = Boolean(sendConfirmation);
      const session = await transport.request("/v1/auth/signup", {
        method: "POST",
        body,
        ...pickRequestOptions(opts),
      });
      return maybePersist(session);
    },

    login: async ({ email, password }, opts = {}) => {
      const session = await transport.request("/v1/auth/login", {
        method: "POST",
        body: { email, password },
        ...pickRequestOptions(opts),
      });
      return maybePersist(session);
    },

    logout: async (params = {}, opts = {}) => {
      const body = {};
      if (params && typeof params === "object") {
        if (params.refreshToken) body.refreshToken = params.refreshToken;
        if (params.allSessions !== undefined) body.allSessions = Boolean(params.allSessions);
      }
      // The token this call logs out: an explicit per-request token, or the
      // one stored on this client.
      const stored = getUserToken();
      const explicit = opts && typeof opts === "object" ? opts.userToken : undefined;
      const loggingOutStored = !explicit || explicit === stored;
      try {
        return await transport.request("/v1/auth/logout", {
          method: "POST",
          includeUserToken: true,
          body,
          ...pickRequestOptions(opts),
        });
      } finally {
        // Forget the stored token even when the request fails (network error,
        // already-expired token): a logged-out client must not keep attaching
        // it to later calls. Skip it if a different token was logged out, or
        // if a new session replaced the stored token while this call was in
        // flight.
        if (loggingOutStored && getUserToken() === stored) {
          setUserToken(null);
        }
      }
    },

    refresh: async (refreshToken, opts = {}) => {
      const session = await refreshOnce(refreshToken, opts);
      return maybePersist(session);
    },

    setPassword: ({ password, currentPassword }, opts = {}) => {
      const body = { password };
      if (currentPassword !== undefined) body.currentPassword = currentPassword;
      return transport.request("/v1/auth/password", {
        method: "POST",
        includeUserToken: true,
        body,
        ...pickRequestOptions(opts),
      });
    },

    updatePassword: ({ password, currentPassword }, opts = {}) => {
      const body = { password };
      if (currentPassword !== undefined) body.currentPassword = currentPassword;
      return transport.request("/v1/auth/password", {
        method: "POST",
        includeUserToken: true,
        body,
        ...pickRequestOptions(opts),
      });
    },

    updateUser: ({ name, avatarUrl, metadata, password, currentPassword }, opts = {}) => {
      const body = {};
      if (name !== undefined) body.name = name;
      if (avatarUrl !== undefined) body.avatarUrl = avatarUrl;
      if (metadata !== undefined) body.metadata = metadata;
      if (password !== undefined) body.password = password;
      if (currentPassword !== undefined) body.currentPassword = currentPassword;
      return transport.request("/v1/auth/me", {
        method: "PATCH",
        includeUserToken: true,
        body,
        ...pickRequestOptions(opts),
      });
    },

    invite: ({ email, redirectTo, name, metadata, expiresIn }, opts = {}) => {
      const body = { email };
      if (redirectTo !== undefined) body.redirectTo = redirectTo;
      if (name !== undefined) body.name = name;
      if (metadata !== undefined) body.metadata = metadata;
      if (expiresIn !== undefined) body.expiresIn = expiresIn;
      return transport.request("/v1/auth/invite", {
        method: "POST",
        body,
        ...pickRequestOptions(opts),
      });
    },

    verifyToken: async ({ type = "invite", token, email, code }, opts = {}) => {
      const body = { type };
      if (token !== undefined) body.token = token;
      if (email !== undefined) body.email = email;
      if (code !== undefined) body.code = code;
      const session = await transport.request("/v1/auth/verify", {
        method: "POST",
        body,
        ...pickRequestOptions(opts),
      });
      return maybePersist(session);
    },

    resendConfirmation: ({ email, redirectTo }, opts = {}) => {
      const body = { email };
      if (redirectTo !== undefined) body.redirectTo = redirectTo;
      return transport.request("/v1/auth/resend-confirmation", {
        method: "POST",
        body,
        ...pickRequestOptions(opts),
      });
    },

    me: (userTokenOrOpts, maybeOpts) => {
      let userToken;
      let reqOpts = {};
      if (typeof userTokenOrOpts === "string") {
        userToken = userTokenOrOpts;
        reqOpts = pickRequestOptions(maybeOpts);
      } else if (userTokenOrOpts && typeof userTokenOrOpts === "object") {
        userToken = userTokenOrOpts.userToken;
        reqOpts = pickRequestOptions(userTokenOrOpts);
      }
      return transport.request("/v1/auth/me", {
        includeUserToken: true,
        ...reqOpts,
        userToken,
      });
    },

    listUsers: (opts = {}) => transport.request("/v1/auth/users", pickRequestOptions(opts)),

    oauthUrl: (provider, projectSlug, redirect) => {
      const prov = encodeSegment(provider, "provider");
      encodeSegment(projectSlug, "projectSlug");
      const q = new URLSearchParams({ project: String(projectSlug) });
      if (redirect !== undefined && redirect !== null && redirect !== "") {
        let parsed;
        try {
          parsed = new URL(String(redirect));
        } catch {
          throw new LitebaseError("litebase-js: redirect must be a valid absolute http(s) URL", {
            code: "VALIDATION_ERROR",
          });
        }
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          throw new LitebaseError("litebase-js: redirect must use http: or https: protocol", {
            code: "VALIDATION_ERROR",
          });
        }
        q.set("redirect", parsed.toString());
      }
      return `${baseUrl}/v1/auth/oauth/${prov}/start?${q.toString()}`;
    },
  };
}

// --- modules/storage.mjs ---
function createStorageModule(transport, { baseUrl }) {
  function listBuckets(opts = {}) {
    return transport.request("/v1/storage/buckets", pickRequestOptions(opts));
  }

  function createBucket(name, isPublic = false, opts = {}) {
    return transport.request("/v1/storage/buckets", {
      method: "POST",
      body: { name, public: isPublic },
      ...pickRequestOptions(opts),
    });
  }

  function setBucketPublic(name, isPublic, opts = {}) {
    return transport.request(`/v1/storage/buckets/${encodeSegment(name, "bucket")}`, {
      method: "PATCH",
      body: { public: isPublic },
      ...pickRequestOptions(opts),
    });
  }

  function deleteBucket(name, opts = {}) {
    return transport.request(`/v1/storage/buckets/${encodeSegment(name, "bucket")}`, {
      method: "DELETE",
      ...pickRequestOptions(opts),
    });
  }

  function listObjects(bucketName, { prefix = "", limit = 200, ...opts } = {}) {
    return transport.request(`/v1/storage/buckets/${encodeSegment(bucketName, "bucket")}/objects`, {
      query: {
        prefix: String(prefix ?? ""),
        limit: toNonNegInt(limit, 200),
      },
      ...pickRequestOptions(opts),
    });
  }

  function upload(bucketName, key, data, contentTypeOrOpts = "application/octet-stream") {
    let contentType = "application/octet-stream";
    let reqOpts = {};
    if (typeof contentTypeOrOpts === "string") {
      contentType = contentTypeOrOpts;
    } else if (contentTypeOrOpts && typeof contentTypeOrOpts === "object") {
      contentType = contentTypeOrOpts.contentType || "application/octet-stream";
      reqOpts = pickRequestOptions(contentTypeOrOpts);
    }

    const headers = { ...(reqOpts.headers || {}), "Content-Type": contentType };
    return transport.request(
      `/v1/storage/objects/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        method: "PUT",
        body: data,
        rawBody: true,
        ...reqOpts,
        headers,
      }
    );
  }

  function uploadMultipart(bucketName, fileOrFormData, opts = {}) {
    const b = encodeSegment(bucketName, "bucket");
    const path = opts.key
      ? `/v1/storage/objects/${b}/${encodePath(opts.key)}`
      : `/v1/storage/objects/${b}`;

    let form;
    if (typeof FormData !== "undefined" && fileOrFormData instanceof FormData) {
      form = fileOrFormData;
    } else {
      form = new FormData();
      const filename = opts.filename || (typeof opts.key === "string" ? opts.key.split("/").pop() : "upload.bin");
      if (typeof Blob !== "undefined" && fileOrFormData instanceof Blob) {
        form.append("file", fileOrFormData, filename);
      } else {
        const blob = new Blob([fileOrFormData], {
          type: opts.contentType || "application/octet-stream",
        });
        form.append("file", blob, filename);
      }
    }

    return transport.request(path, {
      method: "POST",
      body: form,
      rawBody: true,
      ...pickRequestOptions(opts),
    });
  }

  function download(bucketName, key, opts = {}) {
    const { download: forceDownload = false, range, ...rest } = opts || {};
    const reqOpts = pickRequestOptions(rest);
    const headers = { ...(reqOpts.headers || {}) };
    if (range) {
      headers.Range = range;
    }
    return transport.request(
      `/v1/storage/objects/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        query: forceDownload ? { download: "1" } : undefined,
        rawResponse: true,
        ...reqOpts,
        headers,
      }
    );
  }

  function deleteObject(bucketName, key, opts = {}) {
    return transport.request(
      `/v1/storage/objects/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        method: "DELETE",
        ...pickRequestOptions(opts),
      }
    );
  }

  async function signUrl(bucketName, key, { expiresIn = 3600, download: forceDownload = false, ...opts } = {}) {
    const res = await transport.request(
      `/v1/storage/sign/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        method: "POST",
        body: { expiresIn, download: forceDownload },
        ...pickRequestOptions(opts),
      }
    );
    return { ...res, fullUrl: `${baseUrl}${res.url}` };
  }

  function signedUrl(token, { download: forceDownload = false } = {}) {
    const qs = forceDownload ? "?download=1" : "";
    return `${baseUrl}/v1/storage/signed/${encodeSegment(token, "token")}${qs}`;
  }

  function publicUrl(projectSlug, bucketName, key, { download: forceDownload = false } = {}) {
    const qs = forceDownload ? "?download=1" : "";
    return `${baseUrl}/v1/storage/public/${encodeSegment(projectSlug, "projectSlug")}/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}${qs}`;
  }

  function bucket(bucketName) {
    encodeSegment(bucketName, "bucket");
    const name = String(bucketName);
    return {
      name,
      setPublic: (isPublic, opts) => setBucketPublic(name, isPublic, opts),
      deleteBucket: (opts) => deleteBucket(name, opts),
      list: (opts) => listObjects(name, opts),
      listObjects: (opts) => listObjects(name, opts),
      upload: (key, data, contentTypeOrOpts) => upload(name, key, data, contentTypeOrOpts),
      uploadMultipart: (file, opts) => uploadMultipart(name, file, opts),
      download: (key, opts) => download(name, key, opts),
      delete: (key, opts) => deleteObject(name, key, opts),
      signUrl: (key, opts) => signUrl(name, key, opts),
      publicUrl: (projectSlug, key, opts) => publicUrl(projectSlug, name, key, opts),
    };
  }

  return {
    listBuckets,
    createBucket,
    setBucketPublic,
    deleteBucket,
    listObjects,
    upload,
    uploadMultipart,
    download,
    delete: deleteObject,
    signUrl,
    signedUrl,
    publicUrl,
    bucket,
  };
}

// --- modules/realtime.mjs ---
const REALTIME_MAX_SOURCES = 20;
const REALTIME_DEDUPE_WINDOW = 2000;
const REALTIME_STABLE_MS = 5000;
const REALTIME_MAX_RETRY_AFTER_MS = 300000;
const REALTIME_MAX_EVENT_CHARS = 4 * 1024 * 1024;
const REALTIME_FATAL_STATUSES = [400, 401, 403, 404];

// Incremental text/event-stream parser. Feed it decoded text split anywhere;
// it calls onMessage({ event, data, id }) for every complete event.
function createSseParser(onMessage) {
  let buffer = "";
  let skipLineFeed = false;
  let dataLines = [];
  let dataChars = 0;
  let eventName = "";
  let eventId;

  const processLine = (line) => {
    if (line === "") {
      if (dataLines.length) {
        onMessage({ event: eventName || "message", data: dataLines.join("\n"), id: eventId });
      }
      dataLines = [];
      dataChars = 0;
      eventName = "";
      eventId = undefined;
      return;
    }
    if (line[0] === ":") return;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value[0] === " ") value = value.slice(1);
    if (field === "data") {
      dataLines.push(value);
      dataChars += value.length;
    } else if (field === "event") {
      eventName = value;
    } else if (field === "id" && !value.includes("\0")) {
      eventId = value;
    }
  };

  return {
    feed(text) {
      if (!text) return;
      // The LF of a CRLF pair that was split across two chunks.
      if (skipLineFeed && text[0] === "\n") text = text.slice(1);
      skipLineFeed = false;
      buffer += text;

      const lineEnd = /\r\n|\r|\n/g;
      let start = 0;
      let match;
      while ((match = lineEnd.exec(buffer)) !== null) {
        if (match[0] === "\r" && lineEnd.lastIndex === buffer.length) skipLineFeed = true;
        processLine(buffer.slice(start, match.index));
        start = lineEnd.lastIndex;
      }
      buffer = buffer.slice(start);
      if (buffer.length + dataChars > REALTIME_MAX_EVENT_CHARS) {
        throw new LitebaseError("Realtime event is too large", { code: "REALTIME_ERROR" });
      }
    },
  };
}

function realtimeSourceList(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !v || v.includes(","))) {
    throw new LitebaseError(`litebase-js: ${label} must be an array of non-empty names`, {
      code: "VALIDATION_ERROR",
    });
  }
  return value;
}

function createRealtimeModule(transport) {
  /**
   * Subscribe to database changes (`GET /v1/realtime`, Server-Sent Events read
   * with fetch, so keys stay in headers). Reconnects until close() is called or
   * the gateway rejects the subscription.
   */
  function subscribe(options = {}) {
    const {
      tables,
      collections,
      onEvent,
      onReady,
      onReset,
      onError,
      onStatus,
      signal,
      userToken,
      headers = {},
      idleTimeoutMs = 60000,
      reconnectDelayMs = 500,
      maxReconnectDelayMs = 30000,
    } = options;

    const tableList = realtimeSourceList(tables, "tables");
    const collectionList = realtimeSourceList(collections, "collections");
    const sourceCount = tableList.length + collectionList.length;
    if (sourceCount < 1 || sourceCount > REALTIME_MAX_SOURCES) {
      throw new LitebaseError(
        `litebase-js: subscribe needs 1 to ${REALTIME_MAX_SOURCES} tables and collections`,
        { code: "VALIDATION_ERROR" }
      );
    }
    const query = {
      tables: tableList.length ? tableList.join(",") : undefined,
      collections: collectionList.length ? collectionList.join(",") : undefined,
    };
    const idleMs = toNonNegInt(idleTimeoutMs, 60000);
    const baseDelay = toNonNegInt(reconnectDelayMs, 500);
    const maxDelay = toNonNegInt(maxReconnectDelayMs, 30000);

    let lastEventId =
      options.lastEventId === undefined || options.lastEventId === null || options.lastEventId === ""
        ? null
        : String(options.lastEventId);
    let closed = false;
    let connection = null;
    const closing = new AbortController();
    const seen = new Set();

    const report = (err) => {
      if (!onError) {
        console.warn(`litebase-js: realtime: ${err?.message || err}`);
        return;
      }
      try {
        const out = onError(err);
        out?.then?.(undefined, () => {});
      } catch {
        // An error handler that throws has nowhere left to report to.
      }
    };

    // Callbacks belong to the application; they must not break the stream.
    const emit = (callback, value) => {
      if (!callback) return;
      try {
        const out = callback(value);
        out?.then?.(undefined, report);
      } catch (err) {
        report(err);
      }
    };

    const close = () => {
      if (closed) return;
      closed = true;
      signal?.removeEventListener("abort", close);
      closing.abort();
      connection?.abort();
      emit(onStatus, "closed");
    };

    const isDuplicate = (id) => {
      if (id === undefined || id === null) return false;
      if (seen.has(id)) return true;
      seen.add(id);
      if (seen.size > REALTIME_DEDUPE_WINDOW) seen.delete(seen.values().next().value);
      return false;
    };

    // Runs one connection until it ends. Resolves with what to do next.
    async function connect() {
      const controller = new AbortController();
      connection = controller;
      let idleTimer = null;
      let timedOut = false;
      const armIdleTimer = () => {
        clearTimeout(idleTimer);
        if (!idleMs) return;
        idleTimer = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, idleMs);
      };
      controller.signal.addEventListener("abort", () => clearTimeout(idleTimer), { once: true });

      const state = { fatal: false, restart: false, stable: false, retryAfterMs: 0, error: null };
      let readyAt = 0;

      const handle = ({ event, data, id }) => {
        if (closed || state.fatal || state.restart) return;
        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch (cause) {
          report(new LitebaseError("Realtime event is not valid JSON", { code: "REALTIME_ERROR", cause }));
          return;
        }
        if (event === "change") {
          if (id !== undefined) lastEventId = id;
          state.stable = true;
          if (!isDuplicate(parsed?.id ?? id)) emit(onEvent, parsed);
        } else if (event === "ready") {
          // Sent after any replay, so its id is a safe resume point.
          if (id !== undefined) lastEventId = id;
          readyAt = Date.now();
          emit(onReady, parsed);
        } else if (event === "ping") {
          // Heartbeat: only advances the resume point.
          if (id !== undefined) lastEventId = id;
        } else if (event === "reset") {
          if (id !== undefined) lastEventId = id;
          emit(onReset, parsed);
        } else if (event === "error") {
          state.error = new LitebaseError(parsed?.error || "Realtime stream error", {
            code: "REALTIME_ERROR",
            body: parsed,
          });
          if (parsed?.retry === false) state.fatal = true;
          else state.restart = true;
        }
      };

      let reader = null;
      try {
        armIdleTimer();
        const requestHeaders = { ...headers, Accept: "text/event-stream" };
        if (lastEventId !== null) requestHeaders["Last-Event-ID"] = lastEventId;
        // The idle timer replaces the request timeout for this long-lived body.
        // includeUserToken re-reads the stored token on every connection.
        const res = await transport.request("/v1/realtime", {
          query,
          headers: requestHeaders,
          signal: controller.signal,
          rawResponse: true,
          includeUserToken: true,
          userToken,
          timeoutMs: 0,
          retries: 0,
        });
        const contentType = res.headers?.get?.("content-type") || "";
        if (!res.body?.getReader || (contentType && !contentType.includes("text/event-stream"))) {
          res.body?.cancel?.().catch(() => {});
          throw new LitebaseError("Realtime response is not a readable event stream", {
            status: res.status,
            code: "REALTIME_ERROR",
          });
        }
        reader = res.body.getReader();
        controller.signal.addEventListener("abort", () => reader.cancel().catch(() => {}), { once: true });
        emit(onStatus, "open");

        const decoder = new TextDecoder();
        const parser = createSseParser(handle);
        while (!closed && !state.fatal && !state.restart) {
          const { done, value } = await reader.read();
          if (done) break;
          armIdleTimer();
          parser.feed(decoder.decode(value, { stream: true }));
        }
        if (!state.error) {
          state.error = new LitebaseError("Realtime stream ended", { code: "NETWORK_ERROR" });
        }
      } catch (err) {
        state.error =
          err instanceof LitebaseError
            ? err
            : new LitebaseError(err?.message || "Realtime stream failed", { code: "NETWORK_ERROR", cause: err });
        if (REALTIME_FATAL_STATUSES.includes(state.error.status)) state.fatal = true;
        state.retryAfterMs = Math.min(REALTIME_MAX_RETRY_AFTER_MS, state.error.retryAfterMs || 0);
      } finally {
        if (timedOut) {
          state.error = new LitebaseError(`Realtime stream was silent for ${idleMs}ms`, { code: "TIMEOUT" });
        }
        clearTimeout(idleTimer);
        controller.abort();
        connection = null;
      }
      if (readyAt && Date.now() - readyAt >= REALTIME_STABLE_MS) state.stable = true;
      return state;
    }

    async function run() {
      let attempt = 0;
      while (!closed) {
        emit(onStatus, "connecting");
        if (closed) return;
        const state = await connect();
        if (closed) return;
        report(state.error);
        if (state.fatal) {
          close();
          return;
        }
        if (state.stable) attempt = 0;
        const ceiling = Math.min(maxDelay, baseDelay * Math.pow(2, Math.min(attempt, 30)));
        attempt++;
        const delay = Math.max(state.retryAfterMs, ceiling / 2 + Math.random() * (ceiling / 2));
        emit(onStatus, "reconnecting");
        if (closed) return;
        try {
          await sleep(delay, closing.signal);
        } catch {
          return;
        }
      }
    }

    if (signal?.aborted) {
      close();
    } else {
      signal?.addEventListener("abort", close, { once: true });
      // Start after subscribe() has returned, so callbacks can use the handle.
      Promise.resolve().then(run).catch(report);
    }

    return {
      close,
      get lastEventId() {
        return lastEventId;
      },
      get closed() {
        return closed;
      },
    };
  }

  return { subscribe };
}

// --- modules/migrations.mjs ---
// The gateway limits a migration run to 270 seconds.
const MIGRATION_TIMEOUT_MS = 290000;

function createMigrationsModule(transport) {
  /** Applied migrations, oldest first. Needs a service_role key. */
  function list(opts = {}) {
    const { signal, timeoutMs, retries, retryDelayMs, headers } = opts;
    return transport.request("/v1/migrations", { signal, timeoutMs, retries, retryDelayMs, headers });
  }

  /**
   * Apply pending migrations. Never retried automatically. On failure the
   * thrown LitebaseError carries the gateway's `code`, `version`, `sqlState`,
   * `position` and `applied` fields in `body`.
   */
  async function apply(migrations, opts = {}) {
    if (!Array.isArray(migrations)) {
      throw new LitebaseError("litebase-js: migrations must be an array of { version, name, sql }", {
        code: "VALIDATION_ERROR",
      });
    }
    const { dryRun = false, allowOutOfOrder = false, timeoutMs = MIGRATION_TIMEOUT_MS, signal, headers } = opts;
    return transport.request("/v1/migrations", {
      method: "POST",
      body: { migrations, dryRun: Boolean(dryRun), allowOutOfOrder: Boolean(allowOutOfOrder) },
      signal,
      headers,
      timeoutMs,
      retries: 0,
    });
  }

  return { list, apply };
}

// --- webhooks.mjs ---
async function webhookSubtle() {
  if (globalThis.crypto?.subtle) return globalThis.crypto.subtle;
  // Node 18 has no global crypto. The specifier is a variable and marked as
  // ignored so that bundlers for browsers and edge runtimes do not resolve it.
  const specifier = "node:crypto";
  const nodeCrypto = await import(/* webpackIgnore: true */ /* @vite-ignore */ specifier);
  return nodeCrypto.webcrypto.subtle;
}

function webhookError(message, code, cause) {
  return new LitebaseError(`litebase-js: ${message}`, { code, cause });
}

/**
 * Verify the `X-Litebase-Signature` header of a webhook delivery and return the
 * parsed event. `payload` must be the raw request body, exactly as received.
 */
async function verifyWebhookSignature({ payload, header, secret, toleranceSeconds = 300 } = {}) {
  const encoder = new TextEncoder();
  let body;
  if (typeof payload === "string") body = encoder.encode(payload);
  else if (payload instanceof Uint8Array) body = payload;
  else if (payload instanceof ArrayBuffer) body = new Uint8Array(payload);
  else throw webhookError("payload must be the raw body as a string or bytes", "VALIDATION_ERROR");

  if (typeof secret !== "string" || !secret) {
    throw webhookError("secret is required", "VALIDATION_ERROR");
  }
  if (typeof toleranceSeconds !== "number" || !(toleranceSeconds >= 0)) {
    throw webhookError("toleranceSeconds must be a non-negative number", "VALIDATION_ERROR");
  }

  let timestamp = null;
  const signatures = [];
  for (const part of typeof header === "string" ? header.split(",") : []) {
    const [key, value = ""] = part.trim().split("=");
    if (key === "t" && /^\d{1,15}$/.test(value)) timestamp = value;
    else if (key === "v1") signatures.push(value);
  }
  if (timestamp === null || signatures.length === 0) {
    throw webhookError("missing or malformed signature header", "INVALID_SIGNATURE");
  }

  const prefix = encoder.encode(`${timestamp}.`);
  const signed = new Uint8Array(prefix.length + body.length);
  signed.set(prefix, 0);
  signed.set(body, prefix.length);

  const subtle = await webhookSubtle();
  const key = await subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await subtle.sign("HMAC", key, signed));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");

  // Constant time: every character of every candidate is compared.
  let matched = false;
  for (const candidate of signatures) {
    let diff = candidate.length ^ expected.length;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ candidate.charCodeAt(i);
    }
    matched = matched || diff === 0;
  }
  if (!matched) {
    throw webhookError("webhook signature does not match", "INVALID_SIGNATURE");
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > toleranceSeconds) {
    throw webhookError("webhook timestamp is outside the allowed tolerance", "SIGNATURE_EXPIRED");
  }

  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch (cause) {
    throw webhookError("webhook body is not valid JSON", "INVALID_PAYLOAD", cause);
  }
}

// --- client.mjs ---
// Private channel between a client and the scoped clients it creates with
// withUserToken(); not part of the public options.
const CLIENT_INTERNAL = Symbol("litebase.client.internal");

class LitebaseClient {
  /**
   * @param {object} options
   * @param {string} [options.url] - Base URL of the Litebase gateway (alias: `baseUrl`).
   * @param {string} [options.baseUrl] - Base URL of the Litebase gateway (alias: `url`).
   * @param {string} options.apiKey - Project API key (`lb_sk_*` server-side only, or `anon`).
   * @param {string} [options.userToken] - Initial user JWT sent as `X-User-Token`.
   * @param {boolean} [options.persistUserToken] - Automatically store the token returned by `auth.signUp`, `auth.login`, `auth.verifyOtp`, `auth.verifyToken`, and `auth.refresh` on this client. Defaults to `true` in browsers and `false` everywhere else (a server-side client is normally shared by every request, so storing one user's token on it would run other users' queries as that user). On a server, use `client.withUserToken(token)` to get a per-request client.
   * @param {typeof fetch} [options.fetch] - Custom fetch implementation.
   * @param {number} [options.timeoutMs=30000] - Per-attempt request timeout in milliseconds.
   * @param {number} [options.retries=0] - Number of automatic retries on transient errors (408/429/502/503/504/network/timeout).
   * @param {number} [options.retryDelayMs=250] - Base exponential backoff delay in milliseconds.
   * @param {number} [options.maxRetryDelayMs=5000] - Maximum backoff delay in milliseconds.
   * @param {Record<string, string>} [options.headers] - Additional default headers.
   * @param {boolean} [options.allowBrowserSecretKey=false] - Suppress warning when using `lb_sk_*` in browser.
   */
  constructor(options = {}) {
    const {
      url,
      baseUrl,
      apiKey,
      userToken = null,
      persistUserToken,
      fetch: customFetch,
      timeoutMs = 30000,
      retries = 0,
      retryDelayMs = 250,
      maxRetryDelayMs = 5000,
      headers = {},
      allowBrowserSecretKey = false,
    } = options;

    const resolvedUrl = normalizeBaseUrl(url || baseUrl);
    if (!apiKey || typeof apiKey !== "string") {
      throw new LitebaseError("litebase-js: apiKey is required", {
        code: "VALIDATION_ERROR",
      });
    }

    const internal = options[CLIENT_INTERNAL] || null;
    const scoped = Boolean(internal && internal.scoped);
    const inBrowser = isBrowserEnvironment();

    // Storing a user's token on the client is only a safe default when the
    // client belongs to a single user: a browser, or a scoped client created
    // by withUserToken(). An explicit option always wins.
    const persist =
      persistUserToken !== undefined && persistUserToken !== null
        ? Boolean(persistUserToken)
        : scoped || inBrowser;

    // Shared by this client and every scoped client derived from it.
    const shared = (internal && internal.shared) || { refreshInFlight: new Map() };

    if (
      !scoped &&
      inBrowser &&
      apiKey.startsWith("lb_sk_") &&
      !allowBrowserSecretKey
    ) {
      console.warn(
        "litebase-js: WARNING — You are using a server-side secret key (lb_sk_*) in a browser environment. " +
          "Secret keys grant full project access and should only be used on the server. " +
          "Pass { allowBrowserSecretKey: true } to suppress this warning if intentional."
      );
    }

    let currentUserToken = userToken || null;
    const getUserToken = () => currentUserToken;
    const setUserToken = (token) => {
      currentUserToken = token || null;
    };

    const transport = createHttpTransport({
      baseUrl: resolvedUrl,
      fetch: customFetch,
      defaultHeaders: { ...headers, "X-API-Key": apiKey },
      timeoutMs,
      retries,
      retryDelayMs,
      maxRetryDelayMs,
      getUserToken,
    });

    const sqlMod = createSqlModule(transport);
    const nosqlMod = createNoSQLModule(transport);
    const redisMod = createRedisModule(transport);
    const storageMod = createStorageModule(transport, { baseUrl: resolvedUrl });
    const authMod = createAuthModule(transport, {
      baseUrl: resolvedUrl,
      getUserToken,
      setUserToken,
      persistUserToken: persist,
      refreshInFlight: shared.refreshInFlight,
    });

    this.baseUrl = resolvedUrl;
    this.persistUserToken = persist;
    this.request = transport.request;
    this.getUserToken = getUserToken;
    this.setUserToken = setUserToken;
    this.clearUserToken = () => setUserToken(null);

    /**
     * Create a lightweight client for one user / one request. It uses the same
     * URL, API key, fetch, headers, timeout and retry settings as this client
     * but keeps its own user token, so nothing it does (login, refresh,
     * logout, setUserToken) can leak into this client or into other scoped
     * clients. Pass `null` for a client with no user yet.
     */
    this.withUserToken = (token, scopedOptions = {}) =>
      new LitebaseClient({
        ...options,
        userToken: token || null,
        persistUserToken:
          scopedOptions && scopedOptions.persistUserToken !== undefined
            ? scopedOptions.persistUserToken
            : undefined,
        [CLIENT_INTERNAL]: { scoped: true, shared },
      });

    this.sql = sqlMod.sql;
    this.batch = sqlMod.batch;
    this.drizzleProxy = sqlMod.drizzleProxy;

    this.nosql = nosqlMod.collection;
    this.collection = nosqlMod.collection;
    this.listCollections = nosqlMod.listCollections;

    this.redis = redisMod;
    this.storage = storageMod;
    this.bucket = storageMod.bucket;
    this.auth = authMod;
    this.realtime = createRealtimeModule(transport);
    this.migrations = createMigrationsModule(transport);
  }

  /**
   * Check gateway liveness (`GET /health`, unauthenticated).
   */
  health(opts = {}) {
    return this.request("/health", {
      omitDefaultAuth: true,
      signal: opts.signal,
      timeoutMs: opts.timeoutMs,
      retries: opts.retries,
      retryDelayMs: opts.retryDelayMs,
    });
  }
}

function createLitebaseClient(options) {
  return new LitebaseClient(options);
}

function createClient(options) {
  return new LitebaseClient(options);
}

// --- admin.mjs ---
class LitebaseAdmin {
  /**
   * @param {object} options
   * @param {string} [options.url] - Base URL of the Litebase gateway (alias: `baseUrl`).
   * @param {string} [options.baseUrl] - Base URL of the Litebase gateway (alias: `url`).
   * @param {string} options.adminToken - Admin token sent as `X-Admin-Token`.
   * @param {typeof fetch} [options.fetch] - Custom fetch implementation.
   * @param {number} [options.timeoutMs=30000] - Per-attempt timeout in milliseconds.
   * @param {number} [options.retries=0] - Number of automatic retries on transient errors.
   * @param {number} [options.retryDelayMs=250] - Base backoff delay in milliseconds.
   * @param {number} [options.maxRetryDelayMs=5000] - Maximum backoff delay in milliseconds.
   * @param {Record<string, string>} [options.headers] - Additional default headers.
   * @param {boolean} [options.allowBrowserAdminToken=false] - Allow construction in a browser. The admin token grants full control of the platform; only set this for trusted internal tools.
   */
  constructor(options = {}) {
    const {
      url,
      baseUrl,
      adminToken,
      fetch: customFetch,
      timeoutMs = 30000,
      retries = 0,
      retryDelayMs = 250,
      maxRetryDelayMs = 5000,
      headers = {},
      allowBrowserAdminToken = false,
    } = options;

    const resolvedUrl = normalizeBaseUrl(url || baseUrl);
    if (!adminToken || typeof adminToken !== "string") {
      throw new LitebaseError("litebase-js: adminToken is required", {
        code: "VALIDATION_ERROR",
      });
    }

    if (
      !allowBrowserAdminToken &&
      typeof window !== "undefined" &&
      typeof document !== "undefined"
    ) {
      throw new LitebaseError(
        "litebase-js: LitebaseAdmin must not be used in a browser environment (exposes adminToken). Pass allowBrowserAdminToken: true only if you explicitly accept this risk.",
        { code: "SECURITY_ERROR" }
      );
    }

    const transport = createHttpTransport({
      baseUrl: resolvedUrl,
      fetch: customFetch,
      defaultHeaders: { ...headers, "X-Admin-Token": adminToken },
      timeoutMs,
      retries,
      retryDelayMs,
      maxRetryDelayMs,
    });

    this.baseUrl = resolvedUrl;
    this.request = transport.request;
  }

  stats(opts = {}) {
    return this.request("/admin/api/stats", pickRequestOptions(opts));
  }

  // --- Projects ---
  listProjects(opts = {}) {
    return this.request("/admin/api/projects", pickRequestOptions(opts));
  }

  createProject(payload, opts = {}) {
    return this.request("/admin/api/projects", {
      method: "POST",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  updateProject(projectId, payload, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}`, {
      method: "PATCH",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  deleteProject(projectId, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}`, {
      method: "DELETE",
      ...pickRequestOptions(opts),
    });
  }

  updateProjectOAuth(projectId, payload, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/oauth`, {
      method: "PATCH",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  updateProjectStorageLimits(projectId, payload, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/storage-limits`,
      {
        method: "PATCH",
        body: payload,
        ...pickRequestOptions(opts),
      }
    );
  }

  // --- API Keys ---
  listKeys(projectId, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/keys`,
      pickRequestOptions(opts)
    );
  }

  createKey(projectId, payload = {}, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/keys`, {
      method: "POST",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  deleteKey(keyId, opts = {}) {
    return this.request(`/admin/api/keys/${encodeSegment(keyId, "keyId")}`, {
      method: "DELETE",
      ...pickRequestOptions(opts),
    });
  }

  // --- Extensions ---
  listExtensions(projectId, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/extensions`,
      pickRequestOptions(opts)
    );
  }

  enableExtension(projectId, payload, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/extensions`,
      {
        method: "POST",
        body: payload,
        ...pickRequestOptions(opts),
      }
    );
  }

  enablePgvector(projectId, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/pgvector`,
      {
        method: "POST",
        ...pickRequestOptions(opts),
      }
    );
  }

  // --- Row-Level Security (RLS) ---
  getRls(projectId, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/rls`,
      pickRequestOptions(opts)
    );
  }

  toggleRls(projectId, table, payload = {}, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/rls/${encodeSegment(table, "table")}/toggle`,
      {
        method: "POST",
        body: payload,
        ...pickRequestOptions(opts),
      }
    );
  }

  createRlsPolicy(projectId, table, payload, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/rls/${encodeSegment(table, "table")}/policies`,
      {
        method: "POST",
        body: payload,
        ...pickRequestOptions(opts),
      }
    );
  }

  deleteRlsPolicy(projectId, table, policy, opts = {}) {
    return this.request(
      `/admin/api/projects/${encodeSegment(projectId, "projectId")}/rls/${encodeSegment(table, "table")}/policies/${encodeSegment(policy, "policy")}`,
      {
        method: "DELETE",
        ...pickRequestOptions(opts),
      }
    );
  }

  // --- Backups ---
  listBackups(projectId, opts = {}) {
    const query = projectId ? { projectId } : undefined;
    return this.request("/admin/api/backups", { query, ...pickRequestOptions(opts) });
  }

  createBackup(projectId, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/backups`, {
      method: "POST",
      ...pickRequestOptions(opts),
    });
  }

  downloadBackup(backupId, opts = {}) {
    return this.request(`/admin/api/backups/${encodeSegment(backupId, "backupId")}/download`, {
      rawResponse: true,
      ...pickRequestOptions(opts),
    });
  }

  deleteBackup(backupId, opts = {}) {
    return this.request(`/admin/api/backups/${encodeSegment(backupId, "backupId")}`, {
      method: "DELETE",
      ...pickRequestOptions(opts),
    });
  }

  updateBackupSettings(payload, opts = {}) {
    return this.request("/admin/api/settings/backups", {
      method: "PATCH",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  // --- Engines ---
  listEngines(opts = {}) {
    return this.request("/admin/api/engines", pickRequestOptions(opts));
  }

  createEngine(payload, opts = {}) {
    return this.request("/admin/api/engines", {
      method: "POST",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  startEngine(engineId, opts = {}) {
    return this.request(`/admin/api/engines/${encodeSegment(engineId, "engineId")}/start`, {
      method: "POST",
      ...pickRequestOptions(opts),
    });
  }

  stopEngine(engineId, opts = {}) {
    return this.request(`/admin/api/engines/${encodeSegment(engineId, "engineId")}/stop`, {
      method: "POST",
      ...pickRequestOptions(opts),
    });
  }

  deleteEngine(engineId, { removeImage, ...opts } = {}) {
    const query = removeImage !== undefined ? { removeImage: String(Boolean(removeImage)) } : undefined;
    return this.request(`/admin/api/engines/${encodeSegment(engineId, "engineId")}`, {
      method: "DELETE",
      query,
      ...pickRequestOptions(opts),
    });
  }

  // --- Realtime ---
  listRealtimeSources(projectId, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/realtime`, {
      ...pickRequestOptions(opts),
    });
  }

  setRealtimeSource(projectId, table, enabled, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/realtime/${encodeSegment(table, "table")}`, {
      method: "PUT",
      body: { enabled },
      ...pickRequestOptions(opts),
    });
  }

  // --- Webhooks ---
  listWebhooks(projectId, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/webhooks`, {
      ...pickRequestOptions(opts),
    });
  }

  createWebhook(projectId, payload, opts = {}) {
    return this.request(`/admin/api/projects/${encodeSegment(projectId, "projectId")}/webhooks`, {
      method: "POST",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  updateWebhook(webhookId, payload, opts = {}) {
    return this.request(`/admin/api/webhooks/${encodeSegment(webhookId, "webhookId")}`, {
      method: "PATCH",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  deleteWebhook(webhookId, opts = {}) {
    return this.request(`/admin/api/webhooks/${encodeSegment(webhookId, "webhookId")}`, {
      method: "DELETE",
      ...pickRequestOptions(opts),
    });
  }

  rotateWebhookSecret(webhookId, opts = {}) {
    return this.request(`/admin/api/webhooks/${encodeSegment(webhookId, "webhookId")}/rotate-secret`, {
      method: "POST",
      ...pickRequestOptions(opts),
    });
  }

  testWebhook(webhookId, opts = {}) {
    return this.request(`/admin/api/webhooks/${encodeSegment(webhookId, "webhookId")}/test`, {
      method: "POST",
      ...pickRequestOptions(opts),
    });
  }

  listWebhookDeliveries(webhookId, { limit, ...opts } = {}) {
    return this.request(`/admin/api/webhooks/${encodeSegment(webhookId, "webhookId")}/deliveries`, {
      query: { limit },
      ...pickRequestOptions(opts),
    });
  }

  redeliverWebhookDelivery(deliveryId, opts = {}) {
    return this.request(`/admin/api/webhook-deliveries/${encodeSegment(deliveryId, "deliveryId")}/redeliver`, {
      method: "POST",
      ...pickRequestOptions(opts),
    });
  }

  // --- Settings & Dev OTPs ---
  getStorageSettings(opts = {}) {
    return this.request("/admin/api/settings/storage", pickRequestOptions(opts));
  }

  updateStorageSettings(payload, opts = {}) {
    return this.request("/admin/api/settings/storage", {
      method: "PATCH",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  getEmailSettings(opts = {}) {
    return this.request("/admin/api/settings/email", pickRequestOptions(opts));
  }

  updateEmailSettings(payload, opts = {}) {
    return this.request("/admin/api/settings/email", {
      method: "PATCH",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  testEmailSettings(payload, opts = {}) {
    return this.request("/admin/api/settings/email/test", {
      method: "POST",
      body: payload,
      ...pickRequestOptions(opts),
    });
  }

  listDevOtps(opts = {}) {
    return this.request("/admin/api/dev-otps", pickRequestOptions(opts));
  }
}

function createLitebaseAdmin(options) {
  return new LitebaseAdmin(options);
}

module.exports = {
  LitebaseError,
  statusToErrorCode,
  LitebaseClient,
  createLitebaseClient,
  createClient,
  LitebaseAdmin,
  createLitebaseAdmin,
  verifyWebhookSignature,
};
