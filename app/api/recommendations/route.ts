import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import type { RecommendationDoc } from "@/lib/firestoreSchema";

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address");
  if (typeof address !== "string" || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }

  const db = getAdminFirestore();
  const snapshot = await db
    .collection("recommendations")
    .where("walletAddress", "==", address.toLowerCase())
    .get();

  // Sorted here rather than via Firestore orderBy() — combining that with
  // the equality filter above would require a manually-created composite
  // index. Result sets are small (bounded by MAX_CAMPAIGNS_PER_WALLET), so
  // sorting in memory is simpler than requiring Firebase console setup.
  const recommendations = snapshot.docs
    .map((d) => d.data() as RecommendationDoc)
    .sort((a, b) => b.matchScore - a.matchScore);

  return NextResponse.json({ recommendations });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { walletAddress, campaignId, action } = body ?? {};

  if (
    typeof walletAddress !== "string" ||
    !isAddress(walletAddress) ||
    typeof campaignId !== "string" ||
    !campaignId ||
    (action !== "viewed" && action !== "clicked")
  ) {
    return NextResponse.json({ error: "Invalid tracking payload" }, { status: 400 });
  }

  const db = getAdminFirestore();
  const id = `${walletAddress.toLowerCase()}_${campaignId}`;
  const ref = db.collection("recommendations").doc(id);

  const snapshot = await ref.get();
  if (!snapshot.exists) {
    return NextResponse.json({ error: "Recommendation not found" }, { status: 404 });
  }

  await ref.update({ [action]: true });
  return NextResponse.json({ ok: true });
}
