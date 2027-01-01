/**
 * Main-thread client for the OPFS SQLite worker (public/sqlite/db-worker.js).
 *
 * Dual-mode (Phase 1: multi-tab leader):
 * - Leader: owns the worker (holds the OPFS sahpool lock) and serves SQL
 *   for follower tabs over the bus.
 * - Follower: no worker; dbQuery/dbExec/dbBatch proxy to the leader over
 *   BroadcastChannel. OPFS *files* (covers, ebook bytes) stay direct —
 *   they are per-origin and readable from every tab.
 * - Memory: no worker and no reachable leader (storage blocked, bus
 *   unsupported). Every call throws; the store runs the ledger in memory.
 *
 * Browser-only: every function throws when called during SSR. The worker
 * owns the schema (PRAGMA user_version migrations run on first init);
 * this module is a thin typed transport. Repository queries live on top
 * of dbQuery/dbExec.
 */

import { addBusListener, getBus, postBusMessage } from "./bus";
import type { BusMessage } from "./bus";

export type SqlBindValue = string | number | bigint | Uint8Array | null | undefined;
export type SqlBind = SqlBindValue[] | Record<string, SqlBindValue>;
export type SqlRow = Record<string, unknown>;
export interface DbStatement {
  sql: string;
  bind?: SqlBind;
}

/** Which leg the on-device library stands on in this tab. */
export type DbRole = "leader" | "follower" | "memory";

interface PendingEntry {
  resolve: (value: { rows?: SqlRow[]; userVersion?: number }) => void;
  reject: (err: Error) => void;
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, PendingEntry>();

/** Bus round-trips, keyed by `${tabId}:${seq}`. */
interface BusPendingEntry {
  resolve: (value: { rows?: SqlRow[]; userVersion?: number }) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}
let busSeq = 0;
const busPending = new Map<string, BusPendingEntry>();

let role: DbRole | null = null;
let leaderVersion = 0;
let busListening = false;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let probeTimer: ReturnType<typeof setInterval> | null = null;
let promoteTimer: ReturnType<typeof setTimeout> | null = null;
let pingFailures = 0;

const roleListeners = new Set<(role: DbRole) => void>();
const dataListeners = new Set<() => void>();

const EXEC_TIMEOUT_MS = 20_000;
const BATCH_TIMEOUT_MS = 90_000;
// Worker boot has no timeout of its own: a second tab whose SAH-pool lock
// request stalls (instead of failing fast) would hang dbInit() forever and
// the tab would load forever. Bound it — on timeout the worker is
// terminated and boot falls through to the follower/memory paths below.
const INIT_TIMEOUT_MS = 10_000;
const HELLO_TIMEOUT_MS = 1500;
const HELLO_TRIES = 3;
const HELLO_GAP_MS = 300;
const PING_INTERVAL_MS = 2000;
const PING_TIMEOUT_MS = 3000;
const MAX_PING_FAILURES = 2;
const PROMOTE_DELAY_MS = 500;
const LEADER_PROBE_INTERVAL_MS = 10_000;

function sleep(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, ms));
}

let cachedTabId: string | null = null;
/** Unique per page-load; scopes bus request ids to this tab. */
function tabId(): string {
  if (!cachedTabId) {
    try {
      cachedTabId = crypto.randomUUID();
    } catch {
      cachedTabId = `tab-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    }
  }
  return cachedTabId;
}

function failAllPending(err: Error): void {
  for (const [, entry] of pending) entry.reject(err);
  pending.clear();
}

function failAllBusPending(err: Error): void {
  for (const [, entry] of busPending) {
    clearTimeout(entry.timer);
    entry.reject(err);
  }
  busPending.clear();
}

function ensureWorker(): Worker {
  if (typeof window === "undefined") {
    throw new Error("The on-device library is only available in the browser.");
  }
  if (!worker) {
    worker = new Worker("/sqlite/db-worker.js", { type: "module" });
    worker.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as { id?: number; ok?: boolean; error?: string } & {
        rows?: SqlRow[];
        userVersion?: number;
      };
      if (msg == null || typeof msg.id !== "number") return;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.ok) entry.resolve(msg);
      else entry.reject(new Error(msg.error ?? "Database worker error."));
    };
    worker.onerror = () => {
      failAllPending(new Error("The database worker crashed. Reload the page."));
    };
  }
  return worker;
}

/** Terminate the worker and forget it (failed init, promotion loss, close). */
function destroyWorker(): void {
  if (!worker) return;
  try {
    worker.terminate();
  } catch {
    // A dead worker holds no lock.
  }
  worker = null;
  // Drop orphans: a timed-out init may still settle late, and a terminated
  // worker answers nothing. (Callers that need a specific message reject
  // their own entries first; double-reject is a no-op.)
  failAllPending(new Error("Database worker reset."));
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function send<T extends { rows?: SqlRow[]; userVersion?: number }>(
  type: string,
  payload: { sql?: string; bind?: SqlBind; statements?: DbStatement[] } = {},
): Promise<T> {
  const w = ensureWorker();
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: (msg) => resolve(msg as T),
      reject,
    });
    w.postMessage({ id, type, ...payload });
  });
}

/**
 * SELECT/WITH/PRAGMA/EXPLAIN never mutate, so they don't announce
 * `data-changed`. Everything else is conservatively treated as a write
 * (our repository issues only SELECT reads and INSERT/UPDATE/DELETE
 * writes, so the sniff is exact in practice).
 */
export function isReadOnlySql(sql: string): boolean {
  return /^\s*(select|with|pragma|explain|values)\b/i.test(sql);
}

/** Current leg, or null before the first dbInit() resolves. */
export function getDbRole(): DbRole | null {
  return role;
}

/** Fires on leader/follower/memory transitions (not on close). */
export function onDbRoleChange(fn: (role: DbRole) => void): () => void {
  roleListeners.add(fn);
  return () => {
    roleListeners.delete(fn);
  };
}

/** Fires when the leader announces committed writes (followers refresh). */
export function onDbDataChanged(fn: () => void): () => void {
  dataListeners.add(fn);
  return () => {
    dataListeners.delete(fn);
  };
}

function setRole(next: DbRole): void {
  role = next;
  for (const fn of roleListeners) {
    try {
      fn(next);
    } catch {
      // One bad listener must not break role propagation.
    }
  }
}

function announceDataChanged(): void {
  postBusMessage({ kind: "event", name: "data-changed" });
}

/** One request/response round-trip to the leader tab. */
function busRequest(
  type: "hello" | "ping" | "exec" | "batch",
  payload: { sql?: string; bind?: SqlBind; statements?: DbStatement[] },
  timeoutMs: number,
): Promise<{ rows?: SqlRow[]; userVersion?: number }> {
  const bus = getBus();
  if (!bus) {
    return Promise.reject(new Error("Cross-tab channel unavailable."));
  }
  const reqId = `${tabId()}:${++busSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      busPending.delete(reqId);
      reject(new Error("The tab holding the library didn't answer in time."));
    }, timeoutMs);
    busPending.set(reqId, {
      resolve: (msg) => {
        clearTimeout(timer);
        resolve(msg);
      },
      reject: (err) => {
        clearTimeout(timer);
        reject(err);
      },
      timer,
    });
    const posted = postBusMessage({ kind: "req", reqId, type, ...payload });
    if (!posted) {
      const entry = busPending.get(reqId);
      if (entry) {
        busPending.delete(reqId);
        clearTimeout(entry.timer);
        entry.reject(new Error("Cross-tab channel unavailable."));
      }
    }
  });
}

async function respondExec(reqId: string, sql: string, bind: unknown): Promise<void> {
  try {
    const res = await send<{ rows?: SqlRow[] }>("exec", {
      sql,
      bind: bind as SqlBind | undefined,
    });
    postBusMessage({ kind: "res", reqId, ok: true, rows: res.rows ?? [] });
    if (!isReadOnlySql(sql)) announceDataChanged();
  } catch (e) {
    postBusMessage({
      kind: "res",
      reqId,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

async function respondBatch(reqId: string, statements: unknown): Promise<void> {
  try {
    await send("batch", { statements: statements as DbStatement[] });
    postBusMessage({ kind: "res", reqId, ok: true });
    announceDataChanged();
  } catch (e) {
    postBusMessage({
      kind: "res",
      reqId,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

/**
 * Single bus fan-in: settle our own pending responses, surface leader
 * announcements, and — only while leader — serve follower requests.
 */
function handleBusMessage(msg: BusMessage): void {
  if (msg.kind === "res") {
    const entry = busPending.get(msg.reqId);
    if (!entry) return;
    busPending.delete(msg.reqId);
    if (msg.ok) entry.resolve(msg as { rows?: SqlRow[]; userVersion?: number });
    else entry.reject(new Error(msg.error ?? "Leader tab reported an error."));
    return;
  }
  if (msg.kind === "event") {
    if (msg.name === "data-changed") {
      for (const fn of dataListeners) {
        try {
          fn();
        } catch {
          // Listener errors stay local.
        }
      }
    } else if (msg.name === "bye" && role === "follower") {
      // Leader is going away — try to take the lock once it releases.
      schedulePromotion(PROMOTE_DELAY_MS);
    }
    return;
  }
  // Requests: only the lock-holder serves (the sahpool lock guarantees at
  // most one tab ever reaches this branch with a working worker).
  if (role !== "leader" || !worker) return;
  if (msg.type === "ping") {
    postBusMessage({ kind: "res", reqId: msg.reqId, ok: true });
  } else if (msg.type === "hello") {
    postBusMessage({ kind: "res", reqId: msg.reqId, ok: true, userVersion: leaderVersion });
  } else if (msg.type === "exec") {
    void respondExec(msg.reqId, msg.sql ?? "", msg.bind);
  } else if (msg.type === "batch") {
    void respondBatch(msg.reqId, msg.statements);
  }
}

function ensureBusListening(): void {
  if (busListening) return;
  if (!getBus()) return;
  busListening = true;
  addBusListener(handleBusMessage);
}

/** Spawn a worker and run migrations; cleans up the worker on failure. */
async function initWorker(): Promise<number> {
  try {
    const res = await withTimeout(
      send<{ userVersion?: number }>("init"),
      INIT_TIMEOUT_MS,
      "The database worker took too long to start.",
    );
    return res.userVersion ?? 0;
  } catch (e) {
    destroyWorker();
    throw e;
  }
}

/** Ask the leader for its schema version (null when none answers). */
async function helloLeader(): Promise<number | null> {
  for (let i = 0; i < HELLO_TRIES; i++) {
    try {
      const res = await busRequest("hello", {}, HELLO_TIMEOUT_MS);
      if (typeof res.userVersion === "number") return res.userVersion;
    } catch {
      // No answer yet — the leader may still be booting its worker.
    }
    await sleep(HELLO_GAP_MS);
  }
  return null;
}

function stopPingLoop(): void {
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
  pingFailures = 0;
}

function stopProbe(): void {
  if (probeTimer) {
    clearInterval(probeTimer);
    probeTimer = null;
  }
}

async function tryPromote(): Promise<void> {
  if (role !== "follower") return;
  try {
    leaderVersion = await initWorker();
  } catch {
    // Lock still held (or storage broken) — stay follower, keep pinging.
    pingFailures = 0;
    return;
  }
  stopPingLoop();
  stopProbe();
  setRole("leader");
}

function schedulePromotion(delayMs: number): void {
  if (promoteTimer) clearTimeout(promoteTimer);
  promoteTimer = setTimeout(() => {
    promoteTimer = null;
    void tryPromote();
  }, delayMs);
}

async function pingTick(): Promise<void> {
  if (role !== "follower") return;
  try {
    await busRequest("ping", {}, PING_TIMEOUT_MS);
    pingFailures = 0;
  } catch {
    pingFailures += 1;
    if (pingFailures >= MAX_PING_FAILURES) void tryPromote();
  }
}

function startPingLoop(): void {
  stopPingLoop();
  pingTimer = setInterval(() => {
    void pingTick();
  }, PING_INTERVAL_MS);
}

/**
 * Memory mode keeps a slow watch: if a leader ever appears (boot race,
 * storage permission granted late), step up to follower so the tab
 * reconnects instead of staying disconnected forever.
 */
function startLeaderProbe(): void {
  stopProbe();
  probeTimer = setInterval(() => {
    if (role !== "memory") {
      stopProbe();
      return;
    }
    void (async () => {
      const version = await helloLeader();
      if (version == null || role !== "memory") return;
      leaderVersion = version;
      stopProbe();
      startPingLoop();
      setRole("follower");
    })();
  }, LEADER_PROBE_INTERVAL_MS);
}

/**
 * Open the on-device library (idempotent): own the worker when the lock is
 * free (leader), proxy to the tab that owns it when held (follower), or
 * throw when neither is possible (memory — the store fails over to the
 * in-memory ledger).
 */
export async function dbInit(): Promise<{ userVersion: number; role: DbRole }> {
  if (role === "leader" || role === "follower") {
    return { userVersion: leaderVersion, role };
  }
  if (typeof window === "undefined") {
    throw new Error("The on-device library is only available in the browser.");
  }
  ensureBusListening();
  try {
    leaderVersion = await initWorker();
    stopPingLoop();
    stopProbe();
    setRole("leader");
    return { userVersion: leaderVersion, role: "leader" };
  } catch {
    // Lock held, private mode, or crash — never sniff the message: if a
    // leader answers, proxy to it; otherwise run in memory.
  }
  if (getBus()) {
    const version = await helloLeader();
    if (version != null) {
      leaderVersion = version;
      stopProbe();
      startPingLoop();
      setRole("follower");
      return { userVersion: version, role: "follower" };
    }
  }
  stopPingLoop();
  startLeaderProbe();
  setRole("memory");
  throw new Error(
    "The on-device library is unavailable in this tab — storage may be blocked and no open tab is sharing it. Running in memory; changes last for this visit only.",
  );
}

/** Run a SELECT (or any row-returning statement) and get typed rows. */
export async function dbQuery<T extends SqlRow = SqlRow>(
  sql: string,
  bind?: SqlBind,
): Promise<T[]> {
  if (role === null) await dbInit();
  if (role === "follower") {
    const res = await busRequest("exec", { sql, bind }, EXEC_TIMEOUT_MS);
    return (res.rows as T[]) ?? [];
  }
  if (role === "memory") {
    throw new Error("The on-device library is unavailable in this tab.");
  }
  const res = await send<{ rows?: T[] }>("exec", { sql, bind });
  return res.rows ?? [];
}

/** Run a write/DDL statement; resolves when applied. */
export async function dbExec(sql: string, bind?: SqlBind): Promise<void> {
  if (role === null) await dbInit();
  if (role === "follower") {
    await busRequest("exec", { sql, bind }, EXEC_TIMEOUT_MS);
    return;
  }
  if (role === "memory") {
    throw new Error("The on-device library is unavailable in this tab.");
  }
  await send("exec", { sql, bind });
  if (!isReadOnlySql(sql)) announceDataChanged();
}

/**
 * Run many write statements in a single worker round-trip inside one
 * transaction (all-or-nothing per call). Callers should chunk very large
 * lists (~200 statements) so progress UI can paint between chunks.
 */
export async function dbBatch(statements: DbStatement[]): Promise<void> {
  if (statements.length === 0) return;
  if (role === null) await dbInit();
  if (role === "follower") {
    await busRequest("batch", { statements }, BATCH_TIMEOUT_MS);
    return;
  }
  if (role === "memory") {
    throw new Error("The on-device library is unavailable in this tab.");
  }
  await send("batch", { statements });
  announceDataChanged();
}

/**
 * Ask the worker to close the DB, then terminate it and forget it, so the
 * OPFS lock is released. Followers are told to take over (`bye`) and to
 * refresh (`data-changed`). The next dbInit() boots a brand-new worker.
 */
export async function dbClose(): Promise<void> {
  // Tell followers first, while our bus identity is still coherent.
  postBusMessage({ kind: "event", name: "data-changed" });
  postBusMessage({ kind: "event", name: "bye" });
  stopPingLoop();
  stopProbe();
  if (promoteTimer) {
    clearTimeout(promoteTimer);
    promoteTimer = null;
  }
  failAllBusPending(new Error("Database connection closed."));
  if (!worker) {
    role = null;
    return;
  }
  try {
    await send("close");
  } catch {
    // Worker already gone — terminate below regardless.
  } finally {
    failAllPending(new Error("Database connection closed."));
    destroyWorker();
    role = null;
  }
}
