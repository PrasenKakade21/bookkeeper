import { LitebaseError } from "./errors.mjs";
import { createHttpTransport } from "./http.mjs";
import { createAuthModule } from "./modules/auth.mjs";
import { createMigrationsModule } from "./modules/migrations.mjs";
import { createNoSQLModule } from "./modules/nosql.mjs";
import { createRealtimeModule } from "./modules/realtime.mjs";
import { createRedisModule } from "./modules/redis.mjs";
import { createSqlModule } from "./modules/sql.mjs";
import { createStorageModule } from "./modules/storage.mjs";
import { isBrowserEnvironment, normalizeBaseUrl } from "./utils.mjs";

// Private channel between a client and the scoped clients it creates with
// withUserToken(); not part of the public options.
const CLIENT_INTERNAL = Symbol("litebase.client.internal");

export class LitebaseClient {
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

export function createLitebaseClient(options) {
  return new LitebaseClient(options);
}

export function createClient(options) {
  return new LitebaseClient(options);
}
