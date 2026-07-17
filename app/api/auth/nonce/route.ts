import { NextResponse } from "next/server";
import { generateNonce } from "@signinwithethereum/siwe";

const isProd = process.env.NODE_ENV === "production";

export async function GET() {
  const nonce = generateNonce();
  const res = NextResponse.json({ nonce });

  res.cookies.set("siwe_nonce", nonce, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 5 * 60,
  });

  return res;
}
