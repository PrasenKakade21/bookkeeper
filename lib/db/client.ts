/**
 * Main-thread client for the OPFS SQLite worker (public/sqlite/db-worker.js).
 *
 * Browser-only: every function throws when called during SSR. The worker
 * owns the schema (PRAGMA user_version migrations run on first init);
 * this module is a thin typed transport. Repository queries live on top
 * of dbQuery/dbExec.
 */

export type SqlBindValue = string | number | bigint | Uint8Array | null | undefined;
export type SqlBind = SqlBindValue[] | Record<string, SqlBindValue>;
export type SqlRow = Record<string, unknown>;

interface PendingEntry {
  resolve: (value: { rows?: SqlRow[]; userVersion?: number }) => void;
  reject: (err: Error) => void;
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, PendingEntry>();

function failAllPending(err: Error): void {
  for (const [, entry] of pending) entry.reject(err);
  pending.clear();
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

function send<T extends { rows?: SqlRow[]; userVersion?: number }>(
  type: string,
  payload: { sql?: string; bind?: SqlBind } = {},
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

/** Open the OPFS database (idempotent) and run pending migrations. */
export async function dbInit(): Promise<{ userVersion: number }> {
  const res = await send<{ userVersion?: number }>("init");
  return { userVersion: res.userVersion ?? 0 };
}

/** Run a SELECT (or any row-returning statement) and get typed rows. */
export async function dbQuery<T extends SqlRow = SqlRow>(
  sql: string,
  bind?: SqlBind,
): Promise<T[]> {
  const res = await send<{ rows?: T[] }>("exec", { sql, bind });
  return res.rows ?? [];
}

/** Run a write/DDL statement; resolves when applied. */
export async function dbExec(sql: string, bind?: SqlBind): Promise<void> {
  await send("exec", { sql, bind });
}

/**
 * Ask the worker to close the DB, then terminate it and forget it, so the
 * OPFS lock is released. The next dbInit() boots a brand-new worker.
 */
export async function dbClose(): Promise<void> {
  if (!worker) return;
  try {
    await send("close");
  } catch {
    // Worker already gone — terminate below regardless.
  } finally {
    try {
      worker.terminate();
    } catch {
      // Ignore — a dead worker holds no lock.
    }
    worker = null;
    failAllPending(new Error("Database connection closed."));
  }
}
