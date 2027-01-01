import { LitebaseError } from "../errors.mjs";
import { encodeSegment, pickRequestOptions } from "../utils.mjs";

export function createAuthModule(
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
