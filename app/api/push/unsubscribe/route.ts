import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import type { PushSubscriptionsDoc } from "@/lib/firestoreSchema";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const walletAddress = body?.walletAddress as string | undefined;
  const endpoint = body?.endpoint as string | undefined;

  if (typeof walletAddress !== "string" || !isAddress(walletAddress) || !endpoint) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getAdminFirestore();
  const ref = db.collection("pushSubscriptions").doc(walletAddress.toLowerCase());
  const snapshot = await ref.get();
  if (!snapshot.exists) return NextResponse.json({ ok: true });

  const doc = snapshot.data() as PushSubscriptionsDoc;
  await ref.set({
    walletAddress: doc.walletAddress,
    subscriptions: doc.subscriptions.filter((s) => s.endpoint !== endpoint),
  });

  return NextResponse.json({ ok: true });
}
