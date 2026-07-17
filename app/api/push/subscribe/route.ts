import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import type { PushSubscriptionsDoc } from "@/lib/firestoreSchema";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const walletAddress = body?.walletAddress as string | undefined;
  const subscription = body?.subscription as
    | { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
    | undefined;

  if (
    typeof walletAddress !== "string" ||
    !isAddress(walletAddress) ||
    !subscription?.endpoint ||
    !subscription.keys?.p256dh ||
    !subscription.keys?.auth
  ) {
    return NextResponse.json({ error: "Invalid subscription payload" }, { status: 400 });
  }

  const db = getAdminFirestore();
  const ref = db.collection("pushSubscriptions").doc(walletAddress.toLowerCase());
  const snapshot = await ref.get();

  const existing = snapshot.exists
    ? (snapshot.data() as PushSubscriptionsDoc).subscriptions
    : [];

  const withoutDuplicate = existing.filter((s) => s.endpoint !== subscription.endpoint);
  const updated: PushSubscriptionsDoc = {
    walletAddress: walletAddress.toLowerCase(),
    subscriptions: [
      ...withoutDuplicate,
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
        createdAt: Date.now(),
      },
    ],
  };

  await ref.set(updated);
  return NextResponse.json({ ok: true });
}
