import { LitebaseError } from "../errors.mjs";
import { sleep, toNonNegInt } from "../utils.mjs";

const REALTIME_MAX_SOURCES = 20;
const REALTIME_DEDUPE_WINDOW = 2000;
const REALTIME_STABLE_MS = 5000;
const REALTIME_MAX_RETRY_AFTER_MS = 300000;
const REALTIME_MAX_EVENT_CHARS = 4 * 1024 * 1024;
const REALTIME_FATAL_STATUSES = [400, 401, 403, 404];

// Incremental text/event-stream parser. Feed it decoded text split anywhere;
// it calls onMessage({ event, data, id }) for every complete event.
export function createSseParser(onMessage) {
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

export function createRealtimeModule(transport) {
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
