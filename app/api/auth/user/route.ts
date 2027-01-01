import { NextResponse } from "next/server";
import { litebase } from "@/lib/litebase";
import {
  applyRefreshedCookies,
  getServerSession,
  mapLitebaseUser,
  toAuthErrorResponse,
} from "@/lib/auth";

export async function PATCH(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let body: { name?: unknown };
  try {
    body = (await req.json()) as { name?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Name is required." }, { status: 400 });
  }

  try {
    const { user } = await litebase.auth.updateUser({ name }, { userToken: session.token });
    const res = NextResponse.json({ user: mapLitebaseUser(user) });
    applyRefreshedCookies(res, session);
    return res;
  } catch (err) {
    const res = toAuthErrorResponse(err, "Could not update profile.", 400);
    applyRefreshedCookies(res, session);
    return res;
  }
}
