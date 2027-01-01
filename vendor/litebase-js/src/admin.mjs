import { LitebaseError } from "./errors.mjs";
import { createHttpTransport } from "./http.mjs";
import { encodeSegment, normalizeBaseUrl, pickRequestOptions } from "./utils.mjs";

export class LitebaseAdmin {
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

export function createLitebaseAdmin(options) {
  return new LitebaseAdmin(options);
}
