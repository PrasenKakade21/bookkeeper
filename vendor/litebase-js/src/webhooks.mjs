import { LitebaseError } from "./errors.mjs";

async function webhookSubtle() {
  if (globalThis.crypto?.subtle) return globalThis.crypto.subtle;
  // Node 18 has no global crypto. The specifier is a variable and marked as
  // ignored so that bundlers for browsers and edge runtimes do not resolve it.
  const specifier = "node:crypto";
  const nodeCrypto = await import(/* webpackIgnore: true */ /* @vite-ignore */ specifier);
  return nodeCrypto.webcrypto.subtle;
}

function webhookError(message, code, cause) {
  return new LitebaseError(`litebase-js: ${message}`, { code, cause });
}

/**
 * Verify the `X-Litebase-Signature` header of a webhook delivery and return the
 * parsed event. `payload` must be the raw request body, exactly as received.
 */
export async function verifyWebhookSignature({ payload, header, secret, toleranceSeconds = 300 } = {}) {
  const encoder = new TextEncoder();
  let body;
  if (typeof payload === "string") body = encoder.encode(payload);
  else if (payload instanceof Uint8Array) body = payload;
  else if (payload instanceof ArrayBuffer) body = new Uint8Array(payload);
  else throw webhookError("payload must be the raw body as a string or bytes", "VALIDATION_ERROR");

  if (typeof secret !== "string" || !secret) {
    throw webhookError("secret is required", "VALIDATION_ERROR");
  }
  if (typeof toleranceSeconds !== "number" || !(toleranceSeconds >= 0)) {
    throw webhookError("toleranceSeconds must be a non-negative number", "VALIDATION_ERROR");
  }

  let timestamp = null;
  const signatures = [];
  for (const part of typeof header === "string" ? header.split(",") : []) {
    const [key, value = ""] = part.trim().split("=");
    if (key === "t" && /^\d{1,15}$/.test(value)) timestamp = value;
    else if (key === "v1") signatures.push(value);
  }
  if (timestamp === null || signatures.length === 0) {
    throw webhookError("missing or malformed signature header", "INVALID_SIGNATURE");
  }

  const prefix = encoder.encode(`${timestamp}.`);
  const signed = new Uint8Array(prefix.length + body.length);
  signed.set(prefix, 0);
  signed.set(body, prefix.length);

  const subtle = await webhookSubtle();
  const key = await subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await subtle.sign("HMAC", key, signed));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");

  // Constant time: every character of every candidate is compared.
  let matched = false;
  for (const candidate of signatures) {
    let diff = candidate.length ^ expected.length;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ candidate.charCodeAt(i);
    }
    matched = matched || diff === 0;
  }
  if (!matched) {
    throw webhookError("webhook signature does not match", "INVALID_SIGNATURE");
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > toleranceSeconds) {
    throw webhookError("webhook timestamp is outside the allowed tolerance", "SIGNATURE_EXPIRED");
  }

  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch (cause) {
    throw webhookError("webhook body is not valid JSON", "INVALID_PAYLOAD", cause);
  }
}
