import { encodeSegment, pickRequestOptions, toNonNegInt } from "../utils.mjs";

export function createNoSQLModule(transport) {
  function listCollections(opts = {}) {
    return transport.request("/v1/nosql", pickRequestOptions(opts));
  }

  function collection(collectionName) {
    const col = encodeSegment(collectionName, "collection");

    return {
      name: String(collectionName),
      listCollections: (opts = {}) => listCollections(opts),
      insert: (doc, opts = {}) =>
        transport.request(`/v1/nosql/${col}`, {
          method: "POST",
          body: doc,
          ...pickRequestOptions(opts),
        }),
      upsert: (doc, opts = {}) =>
        transport.request(`/v1/nosql/${col}`, {
          method: "POST",
          body: doc,
          ...pickRequestOptions(opts),
        }),
      list: ({ limit = 50, offset = 0, ...opts } = {}) =>
        transport.request(`/v1/nosql/${col}`, {
          query: {
            limit: toNonNegInt(limit, 50),
            offset: toNonNegInt(offset, 0),
          },
          ...pickRequestOptions(opts),
        }),
      find: (filter = {}, { limit = 50, offset = 0, ...opts } = {}) =>
        transport.request(`/v1/nosql/${col}/find`, {
          method: "POST",
          body: {
            filter,
            limit: toNonNegInt(limit, 50),
            offset: toNonNegInt(offset, 0),
          },
          ...pickRequestOptions(opts),
        }),
      get: (id, opts = {}) =>
        transport.request(`/v1/nosql/${col}/${encodeSegment(id, "id")}`, pickRequestOptions(opts)),
      patch: (id, patchData, opts = {}) =>
        transport.request(`/v1/nosql/${col}/${encodeSegment(id, "id")}`, {
          method: "PATCH",
          body: patchData,
          ...pickRequestOptions(opts),
        }),
      delete: (id, opts = {}) =>
        transport.request(`/v1/nosql/${col}/${encodeSegment(id, "id")}`, {
          method: "DELETE",
          ...pickRequestOptions(opts),
        }),
    };
  }

  return { listCollections, collection };
}
