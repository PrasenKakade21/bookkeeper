/**
 * Cross-tab bus for the on-device library (Phase 1: multi-tab leader).
 *
 * Only one tab can hold the OPFS sahpool lock, so exactly one tab owns the
 * SQLite worker (the leader). Other tabs (followers) proxy their SQL to the
 * leader over this BroadcastChannel and refresh when the leader announces
 * `data-changed`. OPFS *files* (covers, ebook bytes) are per-origin and
 * readable from every tab — only SQL needs the proxy.
 *
 * This module is a thin transport: channel singleton, listener fan-out,
 * fire-and-forget post. The request/response protocol lives in client.ts.
 * Browser-only; every export degrades to null/no-op on the server or where
 * BroadcastChannel is unavailable (then the store falls back to the
 * read-only in-memory mode).
 */

/** Bump when the protocol changes so mixed-version tabs ignore each other. */
export const DB_BUS_NAME = "bookkeeper:db:v1";

export type BusRequestType = "hello" | "ping" | "exec" | "batch";

/** Follower → leader. Payloads are `unknown` here; client.ts types them. */
export interface BusRequest {
  kind: "req";
  reqId: string;
  type: BusRequestType;
  sql?: string;
  bind?: unknown;
  statements?: unknown;
}

/** Leader → requester (broadcast to all tabs; matched by reqId). */
export interface BusResponse {
  kind: "res";
  reqId: string;
  ok: boolean;
  rows?: unknown;
  userVersion?: number;
  error?: string;
}

export type BusEventName = "data-changed" | "bye";

/** Fire-and-forget leader announcements. */
export interface BusEvent {
  kind: "event";
  name: BusEventName;
}

export type BusMessage = BusRequest | BusResponse | BusEvent;

const REQUEST_TYPES: readonly string[] = ["hello", "ping", "exec", "batch"];
const EVENT_NAMES: readonly string[] = ["data-changed", "bye"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** Shape-check foreign messages (other tabs may run a newer protocol). */
export function isBusMessage(v: unknown): v is BusMessage {
  if (!isRecord(v)) return false;
  if (v.kind === "req") {
    return (
      typeof v.reqId === "string" &&
      typeof v.type === "string" &&
      REQUEST_TYPES.includes(v.type)
    );
  }
  if (v.kind === "res") {
    return typeof v.reqId === "string" && typeof v.ok === "boolean";
  }
  if (v.kind === "event") {
    return typeof v.name === "string" && EVENT_NAMES.includes(v.name);
  }
  return false;
}

let channel: BroadcastChannel | null = null;
let channelFailed = false;
const listeners = new Set<(msg: BusMessage) => void>();

/** Shared channel, or null where unavailable (server, old browsers). */
export function getBus(): BroadcastChannel | null {
  if (channel || channelFailed) return channel;
  try {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return null;
    }
    const c = new BroadcastChannel(DB_BUS_NAME);
    c.onmessage = (ev: MessageEvent) => {
      if (!isBusMessage(ev.data)) return;
      for (const fn of listeners) {
        try {
          fn(ev.data);
        } catch {
          // One bad listener must not break the bus for the rest.
        }
      }
    };
    channel = c;
    return channel;
  } catch {
    // BroadcastChannel constructor threw (blocked?) — remember, don't retry.
    channelFailed = true;
    return null;
  }
}

/** Subscribe to validated bus messages. Returns an unsubscribe function. */
export function addBusListener(fn: (msg: BusMessage) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Fire-and-forget post. False when there is no channel to post to. */
export function postBusMessage(msg: BusMessage): boolean {
  const c = getBus();
  if (!c) return false;
  try {
    c.postMessage(msg);
    return true;
  } catch {
    // Clone failure on bizarre payloads — the caller treats it as no-bus.
    return false;
  }
}
