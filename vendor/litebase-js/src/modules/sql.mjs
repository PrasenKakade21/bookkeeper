import { LitebaseError } from "../errors.mjs";
import { pickRequestOptions } from "../utils.mjs";

function normalizeRowMode(rowMode) {
  if (rowMode === undefined || rowMode === null) return undefined;
  if (rowMode !== "object" && rowMode !== "array") {
    throw new LitebaseError('litebase-js: rowMode must be "object" or "array"', {
      code: "VALIDATION_ERROR",
    });
  }
  return rowMode;
}

export function createSqlModule(transport) {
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
