import { NextRequest, NextResponse } from "next/server";
import { SiweMessage } from "@signinwithethereum/siwe";
import { ensureSiweConfigured } from "@/lib/auth/siweConfig";
import { createSessionToken } from "@/lib/auth/sessionToken";

const isProd = process.env.NODE_ENV === "production";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { message, signature } = body ?? {};

  if (typeof message !== "string" || typeof signature !== "string") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const nonce = req.cookies.get("siwe_nonce")?.value;
  if (!nonce) {
    return NextResponse.json({ error: "Nonce expired or missing — request a new one" }, { status: 400 });
  }

  const domain = req.headers.get("host");
  if (!domain) {
    return NextResponse.json({ error: "Missing host header" }, { status: 400 });
  }

  await ensureSiweConfigured();

  const siweMessage = new SiweMessage(message);
  const { success, data, error } = await siweMessage.verify(
    { signature, domain, nonce },
    { suppressExceptions: true }
  );

  if (!success || !data) {
    return NextResponse.json({ error: error?.type ?? "Signature verification failed" }, { status: 401 });
  }

  const token = createSessionToken(data.address);
  const res = NextResponse.json({ address: data.address.toLowerCase() });

  res.cookies.set("nova_session", token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  res.cookies.delete("siwe_nonce");

  return res;
}
