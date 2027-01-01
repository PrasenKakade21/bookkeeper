import { LitebaseError } from "../errors.mjs";

// The gateway limits a migration run to 270 seconds.
const MIGRATION_TIMEOUT_MS = 290000;

export function createMigrationsModule(transport) {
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
