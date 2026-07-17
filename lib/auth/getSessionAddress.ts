import type { NextRequest } from "next/server";
import { verifySessionToken } from "./sessionToken";

export function getSessionAddress(req: NextRequest): string | null {
  return verifySessionToken(req.cookies.get("nova_session")?.value)?.address ?? null;
}
