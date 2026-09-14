import { NextResponse } from "next/server";

/**
 * Same-origin cover proxy: `GET /api/cover?url=<encoded image url>`.
 *
 * The client downloads each cover ONCE through here, stores the bytes in the
 * on-device `covers` table, and renders from there afterwards — so the
 * covers API only ever sees one request per book per device instead of one
 * per render. Host allowlist keeps this from becoming an open proxy.
 */

const ALLOWED_HOST = "covers.openlibrary.org";
const MAX_BYTES = 3_000_000;

export async function GET(req: Request) {
  let target: URL;
  try {
    const raw = new URL(req.url).searchParams.get("url");
    if (!raw) throw new Error("missing url");
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "Pass ?url=<cover image url>." }, { status: 400 });
  }
  if (target.protocol !== "https:" || target.hostname !== ALLOWED_HOST) {
    return NextResponse.json(
      { error: "Only Open Library covers are proxied." },
      { status: 403 },
    );
  }
  try {
    const upstream = await fetch(target.toString(), {
      // Slow networks need room: the client shows the typographic cover
      // meanwhile, so waiting longer beats failing fast here.
      signal: AbortSignal.timeout(30000),
    });
    if (upstream.status === 404) {
      // No cover exists for this URL — permanent, not worth a retry.
      return NextResponse.json({ error: "Cover not found upstream." }, { status: 404 });
    }
    if (!upstream.ok) {
      return NextResponse.json({ error: "Cover not found upstream." }, { status: 502 });
    }
    const buf = await upstream.arrayBuffer();
    const type = upstream.headers.get("content-type") ?? "image/jpeg";
    if (!type.startsWith("image/") || buf.byteLength === 0 || buf.byteLength > MAX_BYTES) {
      return NextResponse.json(
        { error: "Upstream did not return a usable image." },
        { status: 502 },
      );
    }
    return new Response(buf, {
      headers: {
        "content-type": type,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not fetch the cover." }, { status: 502 });
  }
}
