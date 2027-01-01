import { pickRequestOptions } from "../utils.mjs";

export function createRedisModule(transport) {
  function command(args, opts = {}) {
    return transport
      .request("/v1/redis", {
        method: "POST",
        body: args,
        ...pickRequestOptions(opts),
      })
      .then((r) => r.result);
  }

  function cmd(...args) {
    return command(args);
  }

  return {
    cmd,
    command,

    // Connection
    ping: (message) => (message !== undefined ? command(["PING", message]) : command(["PING"])),

    // Strings
    get: (key) => command(["GET", key]),
    set: (key, value, optionsOrExSeconds) => {
      const args = ["SET", key, value];
      if (typeof optionsOrExSeconds === "number" && optionsOrExSeconds > 0) {
        args.push("EX", optionsOrExSeconds);
      } else if (optionsOrExSeconds && typeof optionsOrExSeconds === "object") {
        if (optionsOrExSeconds.ex !== undefined) args.push("EX", optionsOrExSeconds.ex);
        if (optionsOrExSeconds.px !== undefined) args.push("PX", optionsOrExSeconds.px);
        if (optionsOrExSeconds.nx) args.push("NX");
        if (optionsOrExSeconds.xx) args.push("XX");
      }
      return command(args);
    },
    setex: (key, seconds, value) => command(["SETEX", key, seconds, value]),
    psetex: (key, milliseconds, value) => command(["PSETEX", key, milliseconds, value]),
    getdel: (key) => command(["GETDEL", key]),
    incr: (key) => command(["INCR", key]),
    decr: (key) => command(["DECR", key]),
    incrby: (key, increment) => command(["INCRBY", key, increment]),
    decrby: (key, decrement) => command(["DECRBY", key, decrement]),
    append: (key, value) => command(["APPEND", key, value]),
    mget: (...keys) => command(["MGET", ...keys]),
    mset: (...entriesOrArgs) => {
      if (entriesOrArgs.length === 1 && entriesOrArgs[0] && typeof entriesOrArgs[0] === "object" && !Array.isArray(entriesOrArgs[0])) {
        const flat = [];
        for (const [k, v] of Object.entries(entriesOrArgs[0])) {
          flat.push(k, v);
        }
        return command(["MSET", ...flat]);
      }
      return command(["MSET", ...entriesOrArgs]);
    },

    // Keys
    del: (...keys) => command(["DEL", ...keys]),
    exists: (...keys) => command(["EXISTS", ...keys]),
    expire: (key, seconds) => command(["EXPIRE", key, seconds]),
    ttl: (key) => command(["TTL", key]),
    pttl: (key) => command(["PTTL", key]),

    // Hashes
    hset: (key, fieldOrMap, value) => {
      if (fieldOrMap && typeof fieldOrMap === "object" && !Array.isArray(fieldOrMap)) {
        const flat = [];
        for (const [f, v] of Object.entries(fieldOrMap)) {
          flat.push(f, v);
        }
        return command(["HSET", key, ...flat]);
      }
      return command(["HSET", key, fieldOrMap, value]);
    },
    hget: (key, field) => command(["HGET", key, field]),
    hgetall: (key) => command(["HGETALL", key]),
    hdel: (key, ...fields) => command(["HDEL", key, ...fields]),
    hincrby: (key, field, increment) => command(["HINCRBY", key, field, increment]),

    // Lists
    lpush: (key, ...values) => command(["LPUSH", key, ...values]),
    rpush: (key, ...values) => command(["RPUSH", key, ...values]),
    lpop: (key, count) => (count !== undefined ? command(["LPOP", key, count]) : command(["LPOP", key])),
    rpop: (key, count) => (count !== undefined ? command(["RPOP", key, count]) : command(["RPOP", key])),
    lrange: (key, start, stop) => command(["LRANGE", key, start, stop]),
    llen: (key) => command(["LLEN", key]),

    // Sets
    sadd: (key, ...members) => command(["SADD", key, ...members]),
    srem: (key, ...members) => command(["SREM", key, ...members]),
    smembers: (key) => command(["SMEMBERS", key]),
    sismember: (key, member) => command(["SISMEMBER", key, member]),

    // Sorted Sets
    zadd: (key, scoreOrEntries, member) => {
      if (Array.isArray(scoreOrEntries)) {
        const flat = [];
        for (const entry of scoreOrEntries) {
          flat.push(entry.score, entry.member);
        }
        return command(["ZADD", key, ...flat]);
      }
      return command(["ZADD", key, scoreOrEntries, member]);
    },
    zrange: (key, start, stop, { withScores = false } = {}) => {
      const args = ["ZRANGE", key, start, stop];
      if (withScores) args.push("WITHSCORES");
      return command(args);
    },
    zrem: (key, ...members) => command(["ZREM", key, ...members]),
    zscore: (key, member) => command(["ZSCORE", key, member]),
  };
}
