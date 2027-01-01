import { encodePath, encodeSegment, pickRequestOptions, toNonNegInt } from "../utils.mjs";

export function createStorageModule(transport, { baseUrl }) {
  function listBuckets(opts = {}) {
    return transport.request("/v1/storage/buckets", pickRequestOptions(opts));
  }

  function createBucket(name, isPublic = false, opts = {}) {
    return transport.request("/v1/storage/buckets", {
      method: "POST",
      body: { name, public: isPublic },
      ...pickRequestOptions(opts),
    });
  }

  function setBucketPublic(name, isPublic, opts = {}) {
    return transport.request(`/v1/storage/buckets/${encodeSegment(name, "bucket")}`, {
      method: "PATCH",
      body: { public: isPublic },
      ...pickRequestOptions(opts),
    });
  }

  function deleteBucket(name, opts = {}) {
    return transport.request(`/v1/storage/buckets/${encodeSegment(name, "bucket")}`, {
      method: "DELETE",
      ...pickRequestOptions(opts),
    });
  }

  function listObjects(bucketName, { prefix = "", limit = 200, ...opts } = {}) {
    return transport.request(`/v1/storage/buckets/${encodeSegment(bucketName, "bucket")}/objects`, {
      query: {
        prefix: String(prefix ?? ""),
        limit: toNonNegInt(limit, 200),
      },
      ...pickRequestOptions(opts),
    });
  }

  function upload(bucketName, key, data, contentTypeOrOpts = "application/octet-stream") {
    let contentType = "application/octet-stream";
    let reqOpts = {};
    if (typeof contentTypeOrOpts === "string") {
      contentType = contentTypeOrOpts;
    } else if (contentTypeOrOpts && typeof contentTypeOrOpts === "object") {
      contentType = contentTypeOrOpts.contentType || "application/octet-stream";
      reqOpts = pickRequestOptions(contentTypeOrOpts);
    }

    const headers = { ...(reqOpts.headers || {}), "Content-Type": contentType };
    return transport.request(
      `/v1/storage/objects/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        method: "PUT",
        body: data,
        rawBody: true,
        ...reqOpts,
        headers,
      }
    );
  }

  function uploadMultipart(bucketName, fileOrFormData, opts = {}) {
    const b = encodeSegment(bucketName, "bucket");
    const path = opts.key
      ? `/v1/storage/objects/${b}/${encodePath(opts.key)}`
      : `/v1/storage/objects/${b}`;

    let form;
    if (typeof FormData !== "undefined" && fileOrFormData instanceof FormData) {
      form = fileOrFormData;
    } else {
      form = new FormData();
      const filename = opts.filename || (typeof opts.key === "string" ? opts.key.split("/").pop() : "upload.bin");
      if (typeof Blob !== "undefined" && fileOrFormData instanceof Blob) {
        form.append("file", fileOrFormData, filename);
      } else {
        const blob = new Blob([fileOrFormData], {
          type: opts.contentType || "application/octet-stream",
        });
        form.append("file", blob, filename);
      }
    }

    return transport.request(path, {
      method: "POST",
      body: form,
      rawBody: true,
      ...pickRequestOptions(opts),
    });
  }

  function download(bucketName, key, opts = {}) {
    const { download: forceDownload = false, range, ...rest } = opts || {};
    const reqOpts = pickRequestOptions(rest);
    const headers = { ...(reqOpts.headers || {}) };
    if (range) {
      headers.Range = range;
    }
    return transport.request(
      `/v1/storage/objects/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        query: forceDownload ? { download: "1" } : undefined,
        rawResponse: true,
        ...reqOpts,
        headers,
      }
    );
  }

  function deleteObject(bucketName, key, opts = {}) {
    return transport.request(
      `/v1/storage/objects/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        method: "DELETE",
        ...pickRequestOptions(opts),
      }
    );
  }

  async function signUrl(bucketName, key, { expiresIn = 3600, download: forceDownload = false, ...opts } = {}) {
    const res = await transport.request(
      `/v1/storage/sign/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}`,
      {
        method: "POST",
        body: { expiresIn, download: forceDownload },
        ...pickRequestOptions(opts),
      }
    );
    return { ...res, fullUrl: `${baseUrl}${res.url}` };
  }

  function signedUrl(token, { download: forceDownload = false } = {}) {
    const qs = forceDownload ? "?download=1" : "";
    return `${baseUrl}/v1/storage/signed/${encodeSegment(token, "token")}${qs}`;
  }

  function publicUrl(projectSlug, bucketName, key, { download: forceDownload = false } = {}) {
    const qs = forceDownload ? "?download=1" : "";
    return `${baseUrl}/v1/storage/public/${encodeSegment(projectSlug, "projectSlug")}/${encodeSegment(bucketName, "bucket")}/${encodePath(key)}${qs}`;
  }

  function bucket(bucketName) {
    encodeSegment(bucketName, "bucket");
    const name = String(bucketName);
    return {
      name,
      setPublic: (isPublic, opts) => setBucketPublic(name, isPublic, opts),
      deleteBucket: (opts) => deleteBucket(name, opts),
      list: (opts) => listObjects(name, opts),
      listObjects: (opts) => listObjects(name, opts),
      upload: (key, data, contentTypeOrOpts) => upload(name, key, data, contentTypeOrOpts),
      uploadMultipart: (file, opts) => uploadMultipart(name, file, opts),
      download: (key, opts) => download(name, key, opts),
      delete: (key, opts) => deleteObject(name, key, opts),
      signUrl: (key, opts) => signUrl(name, key, opts),
      publicUrl: (projectSlug, key, opts) => publicUrl(projectSlug, name, key, opts),
    };
  }

  return {
    listBuckets,
    createBucket,
    setBucketPublic,
    deleteBucket,
    listObjects,
    upload,
    uploadMultipart,
    download,
    delete: deleteObject,
    signUrl,
    signedUrl,
    publicUrl,
    bucket,
  };
}
