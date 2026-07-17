import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/auth/sessionToken";

export async function GET(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("nova_session")?.value);
  return NextResponse.json({ address: session?.address ?? null });
}
