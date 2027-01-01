import { NextResponse } from "next/server";
import { applyRefreshedCookies, getServerSession } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession();
  const res = NextResponse.json(
    { user: session?.user ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
  applyRefreshedCookies(res, session);
  return res;
}
