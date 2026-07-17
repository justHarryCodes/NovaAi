import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { analyzeWallet, getCachedOrFreshProfile } from "@/lib/walletAnalysis";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const address = body?.address;

  if (typeof address !== "string" || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  try {
    const profile = await analyzeWallet(address);
    return NextResponse.json({ profile });
  } catch (err) {
    console.error("analyze-wallet POST failed", err);
    return NextResponse.json({ error: "Analysis failed" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address");

  if (typeof address !== "string" || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  try {
    const profile = await getCachedOrFreshProfile(address);
    return NextResponse.json({ profile });
  } catch (err) {
    console.error("analyze-wallet GET failed", err);
    return NextResponse.json({ error: "Analysis failed" }, { status: 500 });
  }
}
