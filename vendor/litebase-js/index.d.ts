// Type definitions for litebase-js

export interface LitebaseErrorOptions {
  status?: number;
  code?: string;
  body?: unknown;
  cause?: unknown;
}

export declare class LitebaseError extends Error {
  status: number;
  code: string;
  body: unknown;
  cause?: unknown;
  /** Parsed `Retry-After` of the failed response, when it sent one. */
  retryAfterMs?: number;
  constructor(message: string, statusOrOptions?: number | LitebaseErrorOptions, body?: unknown, code?: string);
}

export declare function statusToErrorCode(status: number): string;

export interface RequestOptions {
  /**
   * Cancels the request. For methods that return a raw `Response`
   * (`storage.download`, `admin.downloadBackup`) the signal stays attached
   * after the call resolves, so it also cancels the body download.
   */
  signal?: AbortSignal;
  /**
   * Per-attempt timeout in milliseconds. Covers the response body too, except
   * for raw `Response` results, where it ends once headers arrive.
   */
  timeoutMs?: number;
  /** Retries on transient failures. Applies to GET/HEAD/OPTIONS/PUT only, unless `retryNonIdempotent` is set. */
  retries?: number;
  retryDelayMs?: number;
  /**
   * Also retry POST/PATCH/DELETE requests. Off by default because a retried
   * write can be applied twice. Safe for read-only calls such as
   * `sql("SELECT ...")` or `nosql(...).find()`. Streaming request bodies are
   * never retried.
   */
  retryNonIdempotent?: boolean;
  headers?: Record<string, string>;
  /** User JWT sent as `X-User-Token` for this call only (overrides the stored token). */
  userToken?: string;
}

export interface LowLevelRequestOptions extends RequestOptions {
  method?: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  rawBody?: boolean;
  rawResponse?: boolean;
  includeUserToken?: boolean;
  omitDefaultAuth?: boolean;
}

export interface ClientOptions {
  /** Base URL of the Litebase gateway (alias: `baseUrl`). */
  url?: string;
  /** Base URL of the Litebase gateway (alias: `url`). */
  baseUrl?: string;
  /**
   * Project API key (`lb_sk_*` secret/service_role or `anon`).
   *
   * Security note: `lb_sk_*` secret keys grant full project data-plane access
   * and MUST only be used in trusted server-side environments. Never embed
   * `lb_sk_*` keys in browser bundles.
   */
  apiKey: string;
  /** Initial user JWT sent via `X-User-Token` (used for RLS and `/v1/auth/me`). */
  userToken?: string | null;
  /**
   * Automatically store the JWT returned by `auth.signUp`, `auth.login`,
   * `auth.verifyOtp`, `auth.verifyToken`, and `auth.refresh` on this client,
   * so later `sql()`, `batch()` and `auth.me()` calls send it.
   *
   * Default: `true` in browsers (`typeof window !== "undefined"`), `false`
   * everywhere else. A server-side client is normally shared by every
   * request; storing one user's token on it would make other users' queries
   * run as that user. On a server, call `client.withUserToken(token)` to get
   * a per-request client instead of enabling this.
   */
  persistUserToken?: boolean;
  /** Custom fetch implementation (defaults to `globalThis.fetch`). */
  fetch?: typeof fetch;
  /** Per-attempt request timeout in milliseconds. Default: `30000`. */
  timeoutMs?: number;
  /** Number of retries on transient errors (`408`, `429`, `502`, `503`, `504`, network, timeout). Default: `0`. */
  retries?: number;
  /** Base exponential backoff delay in milliseconds. Default: `250`. */
  retryDelayMs?: number;
  /** Maximum backoff delay in milliseconds. Default: `5000`. */
  maxRetryDelayMs?: number;
  /** Additional default headers sent on every request. */
  headers?: Record<string, string>;
  /** Suppress browser warning when instantiating with a `lb_sk_*` key. Default: `false`. */
  allowBrowserSecretKey?: boolean;
}

export interface HealthResult {
  status: string;
}

/**
 * Shape of each returned row.
 * - `"object"` (default): `{ column: value }`. Duplicate column names
 *   (e.g. `SELECT a.id, b.id`) collapse to one key.
 * - `"array"`: values in `columns` order; duplicates are preserved.
 *   Gateways that predate `rowMode` ignore it and return objects.
 */
export type SqlRowMode = "object" | "array";

export interface SQLResult<T = Record<string, unknown>> {
  columns?: string[];
  rows: T[];
  rowCount: number;
}

export interface SqlRequestOptions extends RequestOptions {
  rowMode?: SqlRowMode;
}

export interface BatchStatement {
  sql: string;
  params?: unknown[];
  /** Overrides the batch-level `rowMode` for this statement. */
  rowMode?: SqlRowMode;
}

export interface BatchResult {
  /** Rows are objects, or arrays for statements run with `rowMode: "array"`. */
  results: SQLResult<Record<string, unknown> | unknown[]>[];
}

export interface NoSQLCollectionInfo {
  collection: string;
  cnt: number;
}

export interface NoSQLDocument<T = Record<string, unknown>> {
  id: string;
  data: T;
  createdAt: string;
  updatedAt: string;
}

export interface NoSQLListOptions extends RequestOptions {
  limit?: number;
  offset?: number;
}

export interface NoSQLCollectionClient<T = Record<string, unknown>> {
  readonly name: string;
  listCollections(opts?: RequestOptions): Promise<{ collections: NoSQLCollectionInfo[] }>;
  insert<D = T>(doc: Record<string, unknown>, opts?: RequestOptions): Promise<NoSQLDocument<D>>;
  upsert<D = T>(doc: Record<string, unknown>, opts?: RequestOptions): Promise<NoSQLDocument<D>>;
  list<D = T>(opts?: NoSQLListOptions): Promise<{ documents: NoSQLDocument<D>[]; count: number }>;
  find<D = T>(filter?: Record<string, unknown>, opts?: NoSQLListOptions): Promise<{ documents: NoSQLDocument<D>[]; count: number }>;
  get<D = T>(id: string, opts?: RequestOptions): Promise<NoSQLDocument<D>>;
  patch<D = T>(id: string, patchData: Record<string, unknown>, opts?: RequestOptions): Promise<NoSQLDocument<D>>;
  delete(id: string, opts?: RequestOptions): Promise<{ deleted: boolean }>;
}

export interface RedisSetOptions {
  ex?: number;
  px?: number;
  nx?: boolean;
  xx?: boolean;
}

export interface RedisZAddEntry {
  score: number;
  member: string;
}

export interface RedisClient {
  cmd<T = unknown>(...args: unknown[]): Promise<T>;
  /** `POST /v1/redis` is not retried unless `opts.retryNonIdempotent` is set. */
  command<T = unknown>(args: unknown[], opts?: RequestOptions): Promise<T>;
  ping(message?: string): Promise<string>;
  get<T = string | null>(key: string): Promise<T>;
  set(key: string, value: string | number, optionsOrExSeconds?: number | RedisSetOptions): Promise<string | null>;
  setex(key: string, seconds: number, value: string | number): Promise<string>;
  psetex(key: string, milliseconds: number, value: string | number): Promise<string>;
  getdel<T = string | null>(key: string): Promise<T>;
  incr(key: string): Promise<number>;
  decr(key: string): Promise<number>;
  incrby(key: string, increment: number): Promise<number>;
  decrby(key: string, decrement: number): Promise<number>;
  append(key: string, value: string): Promise<number>;
  mget<T = (string | null)[]>(...keys: string[]): Promise<T>;
  mset(entries: Record<string, string | number>): Promise<string>;
  mset(...keyValues: (string | number)[]): Promise<string>;
  del(...keys: string[]): Promise<number>;
  exists(...keys: string[]): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  ttl(key: string): Promise<number>;
  pttl(key: string): Promise<number>;
  hset(key: string, field: string, value: string | number): Promise<number>;
  hset(key: string, fields: Record<string, string | number>): Promise<number>;
  hget<T = string | null>(key: string, field: string): Promise<T>;
  hgetall<T = Record<string, string>>(key: string): Promise<T>;
  hdel(key: string, ...fields: string[]): Promise<number>;
  hincrby(key: string, field: string, increment: number): Promise<number>;
  lpush(key: string, ...values: (string | number)[]): Promise<number>;
  rpush(key: string, ...values: (string | number)[]): Promise<number>;
  lpop<T = string | string[] | null>(key: string, count?: number): Promise<T>;
  rpop<T = string | string[] | null>(key: string, count?: number): Promise<T>;
  lrange<T = string[]>(key: string, start: number, stop: number): Promise<T>;
  llen(key: string): Promise<number>;
  sadd(key: string, ...members: (string | number)[]): Promise<number>;
  srem(key: string, ...members: (string | number)[]): Promise<number>;
  smembers<T = string[]>(key: string): Promise<T>;
  sismember(key: string, member: string | number): Promise<number>;
  zadd(key: string, score: number, member: string): Promise<number>;
  zadd(key: string, entries: RedisZAddEntry[]): Promise<number>;
  zrange<T = string[]>(key: string, start: number, stop: number, opts?: { withScores?: boolean }): Promise<T>;
  zrem(key: string, ...members: string[]): Promise<number>;
  zscore(key: string, member: string): Promise<string | null>;
}

export interface StorageBucket {
  id: string;
  projectId: string;
  name: string;
  public: boolean;
  objectCount: number;
  usedBytes: number;
  createdAt: string;
}

export interface StorageQuota {
  projectUsedBytes: number;
  projectMaxTotalBytes: number;
  projectMaxFileBytes: number;
  globalUsedBytes: number;
  globalMaxTotalBytes: number;
  globalMaxFileBytes: number;
  effectiveMaxFileBytes: number;
}

export interface StorageObject {
  id: string;
  bucket: string;
  key: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  publicUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StorageListObjectsOptions extends RequestOptions {
  prefix?: string;
  limit?: number;
}

export interface StorageUploadOptions extends RequestOptions {
  contentType?: string;
}

export interface StorageMultipartOptions extends RequestOptions {
  key?: string;
  filename?: string;
  contentType?: string;
}

export interface StorageDownloadOptions extends RequestOptions {
  download?: boolean;
  range?: string;
}

export interface StorageSignOptions extends RequestOptions {
  expiresIn?: number;
  download?: boolean;
}

export interface SignedUrlResult {
  url: string;
  fullUrl: string;
  token: string;
  expiresAt: string;
  expiresIn: number;
}

/**
 * Body accepted by `storage.upload`. Streams (`ReadableStream`, Node.js
 * `Readable`, or any async iterable of bytes) are sent with
 * `duplex: "half"` and are never retried, because a stream can be read
 * only once.
 */
export type StorageUploadBody = BodyInit | AsyncIterable<Uint8Array>;

export interface StorageBucketClient {
  readonly name: string;
  setPublic(isPublic: boolean, opts?: RequestOptions): Promise<StorageBucket>;
  deleteBucket(opts?: RequestOptions): Promise<{ deleted: boolean }>;
  list(opts?: StorageListObjectsOptions): Promise<{ bucket: string; public: boolean; objects: StorageObject[]; count: number }>;
  listObjects(opts?: StorageListObjectsOptions): Promise<{ bucket: string; public: boolean; objects: StorageObject[]; count: number }>;
  upload(key: string, data: StorageUploadBody, contentTypeOrOpts?: string | StorageUploadOptions): Promise<StorageObject>;
  uploadMultipart(file: FormData | Blob | ArrayBuffer | Uint8Array | string, opts?: StorageMultipartOptions): Promise<StorageObject>;
  download(key: string, opts?: StorageDownloadOptions): Promise<Response>;
  delete(key: string, opts?: RequestOptions): Promise<{ deleted: boolean }>;
  signUrl(key: string, opts?: StorageSignOptions): Promise<SignedUrlResult>;
  publicUrl(projectSlug: string, key: string, opts?: { download?: boolean }): string;
}

export interface StorageClient {
  listBuckets(opts?: RequestOptions): Promise<{ buckets: StorageBucket[]; quota: StorageQuota }>;
  createBucket(name: string, isPublic?: boolean, opts?: RequestOptions): Promise<StorageBucket>;
  setBucketPublic(name: string, isPublic: boolean, opts?: RequestOptions): Promise<StorageBucket>;
  deleteBucket(name: string, opts?: RequestOptions): Promise<{ deleted: boolean }>;
  listObjects(bucket: string, opts?: StorageListObjectsOptions): Promise<{ bucket: string; public: boolean; objects: StorageObject[]; count: number }>;
  upload(bucket: string, key: string, data: StorageUploadBody, contentTypeOrOpts?: string | StorageUploadOptions): Promise<StorageObject>;
  uploadMultipart(bucket: string, file: FormData | Blob | ArrayBuffer | Uint8Array | string, opts?: StorageMultipartOptions): Promise<StorageObject>;
  download(bucket: string, key: string, opts?: StorageDownloadOptions): Promise<Response>;
  delete(bucket: string, key: string, opts?: RequestOptions): Promise<{ deleted: boolean }>;
  signUrl(bucket: string, key: string, opts?: StorageSignOptions): Promise<SignedUrlResult>;
  signedUrl(token: string, opts?: { download?: boolean }): string;
  publicUrl(projectSlug: string, bucket: string, key: string, opts?: { download?: boolean }): string;
  bucket(name: string): StorageBucketClient;
}

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  provider: "email" | "google" | "github" | string;
  name: string;
  avatarUrl: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthSession {
  token: string;
  refreshToken?: string;
  expiresIn?: number;
  user: AuthUser;
}

export interface SignUpResult {
  token?: string;
  refreshToken?: string;
  expiresIn?: number;
  user: AuthUser;
  emailConfirmationRequired?: boolean;
  confirmationSent?: boolean;
  delivery?: "smtp" | "resend" | "dev_inbox" | string;
}

export interface InviteUserParams {
  email: string;
  redirectTo?: string;
  name?: string;
  metadata?: Record<string, unknown>;
  expiresIn?: number;
}

export interface InviteUserResult {
  sent: boolean;
  email: string;
  expiresIn: number;
  delivery: "smtp" | "resend" | "dev_inbox" | string;
  devToken?: string;
  devCode?: string;
  devLink?: string;
}

export interface VerifyTokenParams {
  type?: "invite" | "email_confirm";
  token?: string;
  email?: string;
  code?: string;
}

export interface UpdateUserParams {
  name?: string;
  avatarUrl?: string;
  metadata?: Record<string, unknown>;
  password?: string;
  currentPassword?: string;
}

export interface SetPasswordParams {
  password: string;
  currentPassword?: string;
}

export interface LogoutParams {
  refreshToken?: string;
  allSessions?: boolean;
}

export interface SendOtpResult {
  sent: boolean;
  email: string;
  expiresIn: number;
  delivery: "smtp" | "resend" | "dev_inbox" | string;
}

export interface AuthClient {
  getUserToken(): string | null;
  setUserToken(token: string | null): void;
  clearUserToken(): void;
  sendOtp(email: string, opts?: RequestOptions): Promise<SendOtpResult>;
  verifyOtp(email: string, code: string, opts?: RequestOptions): Promise<AuthSession>;
  signUp(
    params: {
      email: string;
      password: string;
      name?: string;
      redirectTo?: string;
      sendConfirmation?: boolean;
    },
    opts?: RequestOptions
  ): Promise<SignUpResult>;
  login(params: { email: string; password: string }, opts?: RequestOptions): Promise<AuthSession>;
  /**
   * Revokes the session. The token stored on this client is cleared even if
   * the request fails, unless `opts.userToken` named a different token.
   */
  logout(params?: LogoutParams, opts?: RequestOptions): Promise<{ loggedOut: boolean }>;
  /**
   * Exchanges a refresh token for a new session. Refresh tokens are
   * single-use and the gateway revokes all sessions when one is presented
   * twice, so concurrent calls with the same token (including from clients
   * created by `withUserToken`) share a single request; the `opts` of the
   * first caller apply.
   */
  refresh(refreshToken: string, opts?: RequestOptions): Promise<AuthSession>;
  setPassword(params: SetPasswordParams, opts?: RequestOptions): Promise<{ updated: boolean }>;
  updatePassword(params: SetPasswordParams, opts?: RequestOptions): Promise<{ updated: boolean }>;
  updateUser(params: UpdateUserParams, opts?: RequestOptions): Promise<{ user: AuthUser }>;
  invite(params: InviteUserParams, opts?: RequestOptions): Promise<InviteUserResult>;
  verifyToken(params: VerifyTokenParams, opts?: RequestOptions): Promise<AuthSession>;
  resendConfirmation(
    params: { email: string; redirectTo?: string },
    opts?: RequestOptions
  ): Promise<{ sent: boolean; email: string; expiresIn: number; delivery?: string }>;
  me(userToken?: string | RequestOptions, opts?: RequestOptions): Promise<{ user: AuthUser }>;
  listUsers(opts?: RequestOptions): Promise<{ users: AuthUser[] }>;
  oauthUrl(provider: "google" | "github", projectSlug: string, redirect?: string): string;
}

/** A webhook test delivery (`type: "PING"`) has only `id`, `type`, `projectId` and `occurredAt`. */
export interface ChangeEvent<T = Record<string, unknown>> {
  /** Stable id; delivery is at least once. */
  id: string;
  seq: number;
  type: "INSERT" | "UPDATE" | "DELETE" | "PING";
  source: "table" | "nosql";
  table?: string;
  collection?: string;
  key: Record<string, unknown>;
  /** `null` for DELETE and when `truncated`. NoSQL records are `{ id, data, createdAt, updatedAt }`. */
  record: T | null;
  truncated: boolean;
  /** Start time of the writing transaction. */
  occurredAt: string;
  /** Present in webhook deliveries. */
  projectId?: string;
}

export type RealtimeStatus = "connecting" | "open" | "reconnecting" | "closed";

export interface RealtimeSubscribeOptions<T = Record<string, unknown>> {
  tables?: string[];
  collections?: string[];
  onEvent?: (event: ChangeEvent<T>) => void;
  onReady?: (info: { seq: number }) => void;
  /** The resume point is gone: refetch your data. */
  onReset?: (info: { seq: number }) => void;
  onError?: (error: unknown) => void;
  onStatus?: (status: RealtimeStatus) => void;
  signal?: AbortSignal;
  /** Resume after this event sequence number. */
  lastEventId?: string | number | null;
  /** Fixed user JWT; by default the client's current token is read on each connection. */
  userToken?: string;
  headers?: Record<string, string>;
  /** Reconnect when nothing arrives for this long. Default: `60000`; `0` disables. */
  idleTimeoutMs?: number;
  /** Base reconnect delay. Default: `500`. */
  reconnectDelayMs?: number;
  /** Maximum reconnect delay. Default: `30000`. */
  maxReconnectDelayMs?: number;
}

export interface RealtimeSubscription {
  close(): void;
  readonly lastEventId: string | null;
  readonly closed: boolean;
}

export interface RealtimeClient {
  subscribe<T = Record<string, unknown>>(options: RealtimeSubscribeOptions<T>): RealtimeSubscription;
}

export interface Migration {
  /** 1-18 digits, compared as a number. */
  version: string;
  name: string;
  sql: string;
}

export interface AppliedMigration {
  version: string;
  name: string;
  checksum: string;
  appliedAt: string;
  durationMs: number;
}

export interface MigrationApplyResult {
  /** With `dryRun`, what would run. */
  applied: { version: string; name: string; durationMs?: number }[];
  skipped: string[];
  dryRun: boolean;
}

/** `LitebaseError.body` of a rejected `migrations.apply` (HTTP 409 or 422). */
export interface MigrationErrorBody {
  error: string;
  code?: "checksum_mismatch" | "out_of_order" | "locked" | "migration_failed";
  version?: string;
  sqlState?: string;
  position?: number;
  applied?: { version: string; name: string; durationMs?: number }[];
}

export interface MigrationsClient {
  list(opts?: RequestOptions): Promise<{ migrations: AppliedMigration[] }>;
  /** Never retried automatically. Default `timeoutMs`: `290000`. */
  apply(
    migrations: Migration[],
    opts?: { dryRun?: boolean; allowOutOfOrder?: boolean; timeoutMs?: number; signal?: AbortSignal; headers?: Record<string, string> }
  ): Promise<MigrationApplyResult>;
}

export interface RealtimeSource {
  table: string;
  kind: "table" | "nosql";
  hasPrimaryKey: boolean;
  rlsEnabled: boolean;
  enabled: boolean;
}

export interface Webhook {
  id: string;
  projectId: string;
  name: string;
  url: string;
  tables: string[];
  events: ("INSERT" | "UPDATE" | "DELETE")[];
  enabled: boolean;
  consecutiveFailures: number;
  disabledReason: string;
  createdAt: string;
}

export interface WebhookInput {
  name: string;
  url: string;
  /** Table names, `nosql:<collection>` or `nosql:*`. Empty means every captured source. */
  tables?: string[];
  events: Webhook["events"];
}

export interface WebhookDelivery {
  id: string;
  eventId: string;
  eventType: string;
  status: "pending" | "success" | "failed";
  attempts: number;
  lastStatusCode: number | null;
  lastError: string;
  nextAttemptAt: string | null;
  createdAt: string;
  deliveredAt: string | null;
}

/** Rejects with `LitebaseError` (`INVALID_SIGNATURE`, `SIGNATURE_EXPIRED`, `INVALID_PAYLOAD`, `VALIDATION_ERROR`). */
export declare function verifyWebhookSignature<T = ChangeEvent>(params: {
  /** The raw request body, exactly as received. */
  payload: string | Uint8Array | ArrayBuffer;
  /** The `X-Litebase-Signature` header. */
  header: string | null | undefined;
  secret: string;
  /** Default: `300`. */
  toleranceSeconds?: number;
}): Promise<T>;

export declare class LitebaseClient {
  readonly baseUrl: string;
  /** Whether tokens returned by auth calls are stored on this client. */
  readonly persistUserToken: boolean;
  readonly redis: RedisClient;
  readonly storage: StorageClient;
  readonly auth: AuthClient;
  readonly realtime: RealtimeClient;
  readonly migrations: MigrationsClient;
  constructor(options: ClientOptions);
  request<T = unknown>(path: string, opts?: LowLevelRequestOptions): Promise<T>;
  health(opts?: RequestOptions): Promise<HealthResult>;
  getUserToken(): string | null;
  setUserToken(token: string | null): void;
  clearUserToken(): void;
  /**
   * Returns a lightweight client for one user or one request. It reuses this
   * client's URL, API key, fetch, headers, timeout and retry settings but has
   * its own user token: logging in, refreshing, logging out or calling
   * `setUserToken` on it never affects this client or other scoped clients.
   * Pass `null` for a client with no user yet. Scoped clients store tokens
   * returned by auth calls unless `opts.persistUserToken` is `false`.
   *
   * @example
   * // one shared client per process, one scoped client per request
   * const user = db.withUserToken(req.headers["x-user-token"]);
   * const { rows } = await user.sql("SELECT * FROM notes");
   */
  withUserToken(token: string | null, opts?: { persistUserToken?: boolean }): LitebaseClient;
  sql<T extends unknown[] = unknown[]>(sql: string, params: unknown[] | undefined, opts: SqlRequestOptions & { rowMode: "array" }): Promise<SQLResult<T>>;
  sql<T = Record<string, unknown>>(sql: string, params?: unknown[], opts?: SqlRequestOptions): Promise<SQLResult<T>>;
  /** `opts.rowMode` is the default for every statement; a statement's own `rowMode` wins. */
  batch(statements: BatchStatement[], opts?: SqlRequestOptions): Promise<BatchResult>;
  /**
   * Adapter for `drizzle-orm/pg-proxy`. Requests `rowMode: "array"` so joins
   * with duplicate column names map correctly; falls back to rebuilding rows
   * from objects on gateways without `rowMode` support.
   */
  drizzleProxy(opts?: RequestOptions): (sql: string, params: unknown[], method: "all" | "execute" | "get" | "values" | "run") => Promise<{ rows: unknown[] }>;
  nosql<T = Record<string, unknown>>(collection: string): NoSQLCollectionClient<T>;
  collection<T = Record<string, unknown>>(collection: string): NoSQLCollectionClient<T>;
  listCollections(opts?: RequestOptions): Promise<{ collections: NoSQLCollectionInfo[] }>;
  bucket(name: string): StorageBucketClient;
}

export declare function createLitebaseClient(options: ClientOptions): LitebaseClient;
export declare function createClient(options: ClientOptions): LitebaseClient;

export interface AdminClientOptions {
  /** Base URL of the Litebase gateway (alias: `baseUrl`). */
  url?: string;
  /** Base URL of the Litebase gateway (alias: `url`). */
  baseUrl?: string;
  /** Admin token sent via `X-Admin-Token`. */
  adminToken: string;
  /** Custom fetch implementation (defaults to `globalThis.fetch`). */
  fetch?: typeof fetch;
  /** Per-attempt request timeout in milliseconds. Default: `30000`. */
  timeoutMs?: number;
  /** Number of retries on transient errors. Default: `0`. */
  retries?: number;
  /** Base exponential backoff delay in milliseconds. Default: `250`. */
  retryDelayMs?: number;
  /** Maximum backoff delay in milliseconds. Default: `5000`. */
  maxRetryDelayMs?: number;
  /** Additional default headers sent on every request. */
  headers?: Record<string, string>;
  /**
   * `LitebaseAdmin` throws when constructed in a browser, because the admin
   * token grants full control of the platform. Set this only for trusted
   * internal tools. Default: `false`.
   */
  allowBrowserAdminToken?: boolean;
}

export declare class LitebaseAdmin {
  readonly baseUrl: string;
  constructor(options: AdminClientOptions);
  request<T = unknown>(path: string, opts?: LowLevelRequestOptions): Promise<T>;
  stats<T = Record<string, unknown>>(opts?: RequestOptions): Promise<T>;
  listProjects<T = unknown>(opts?: RequestOptions): Promise<T>;
  createProject<T = { project: Record<string, unknown>; apiKey: string }>(payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  updateProject<T = Record<string, unknown>>(projectId: string, payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  deleteProject<T = Record<string, unknown>>(projectId: string, opts?: RequestOptions): Promise<T>;
  updateProjectOAuth<T = Record<string, unknown>>(projectId: string, payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  updateProjectStorageLimits<T = Record<string, unknown>>(projectId: string, payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  listKeys<T = unknown>(projectId: string, opts?: RequestOptions): Promise<T>;
  createKey<T = { key: Record<string, unknown>; apiKey: string }>(projectId: string, payload?: { name?: string; role?: "service_role" | "anon" }, opts?: RequestOptions): Promise<T>;
  deleteKey<T = Record<string, unknown>>(keyId: string, opts?: RequestOptions): Promise<T>;
  listExtensions<T = unknown>(projectId: string, opts?: RequestOptions): Promise<T>;
  enableExtension<T = Record<string, unknown>>(projectId: string, payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  enablePgvector<T = Record<string, unknown>>(projectId: string, opts?: RequestOptions): Promise<T>;
  getRls<T = unknown>(projectId: string, opts?: RequestOptions): Promise<T>;
  toggleRls<T = Record<string, unknown>>(projectId: string, table: string, payload?: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  createRlsPolicy<T = Record<string, unknown>>(projectId: string, table: string, payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  deleteRlsPolicy<T = Record<string, unknown>>(projectId: string, table: string, policy: string, opts?: RequestOptions): Promise<T>;
  listBackups<T = unknown>(projectId?: string, opts?: RequestOptions): Promise<T>;
  createBackup<T = Record<string, unknown>>(projectId: string, opts?: RequestOptions): Promise<T>;
  downloadBackup(backupId: string, opts?: RequestOptions): Promise<Response>;
  deleteBackup<T = Record<string, unknown>>(backupId: string, opts?: RequestOptions): Promise<T>;
  updateBackupSettings<T = Record<string, unknown>>(payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  listEngines<T = unknown>(opts?: RequestOptions): Promise<T>;
  createEngine<T = Record<string, unknown>>(payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  startEngine<T = Record<string, unknown>>(engineId: string, opts?: RequestOptions): Promise<T>;
  stopEngine<T = Record<string, unknown>>(engineId: string, opts?: RequestOptions): Promise<T>;
  deleteEngine<T = Record<string, unknown>>(engineId: string, opts?: RequestOptions & { removeImage?: boolean }): Promise<T>;
  listRealtimeSources(projectId: string, opts?: RequestOptions): Promise<{ sources: RealtimeSource[]; connections: number }>;
  setRealtimeSource(projectId: string, table: string, enabled: boolean, opts?: RequestOptions): Promise<{ table: string; enabled: boolean }>;
  listWebhooks(projectId: string, opts?: RequestOptions): Promise<{ webhooks: Webhook[] }>;
  createWebhook(projectId: string, payload: WebhookInput, opts?: RequestOptions): Promise<{ webhook: Webhook; secret: string }>;
  updateWebhook(webhookId: string, payload: Partial<WebhookInput> & { enabled?: boolean }, opts?: RequestOptions): Promise<{ webhook: Webhook }>;
  deleteWebhook(webhookId: string, opts?: RequestOptions): Promise<{ deleted: boolean }>;
  rotateWebhookSecret(webhookId: string, opts?: RequestOptions): Promise<{ secret: string }>;
  testWebhook(webhookId: string, opts?: RequestOptions): Promise<{ deliveryId: string }>;
  listWebhookDeliveries(webhookId: string, opts?: RequestOptions & { limit?: number }): Promise<{ deliveries: WebhookDelivery[] }>;
  redeliverWebhookDelivery(deliveryId: string, opts?: RequestOptions): Promise<{ queued: boolean }>;
  getStorageSettings<T = Record<string, unknown>>(opts?: RequestOptions): Promise<T>;
  updateStorageSettings<T = Record<string, unknown>>(payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  getEmailSettings<T = Record<string, unknown>>(opts?: RequestOptions): Promise<T>;
  updateEmailSettings<T = Record<string, unknown>>(payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  testEmailSettings<T = Record<string, unknown>>(payload: Record<string, unknown>, opts?: RequestOptions): Promise<T>;
  listDevOtps<T = unknown>(opts?: RequestOptions): Promise<T>;
}

export declare function createLitebaseAdmin(options: AdminClientOptions): LitebaseAdmin;
