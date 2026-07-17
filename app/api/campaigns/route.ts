import { NextRequest, NextResponse } from "next/server";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import { computeCampaignEstimates } from "@/lib/audienceMatch";
import { generateRecommendationsForCampaign } from "@/lib/recommendations";
import type { CampaignDoc, InterestCategory, SupportedChain } from "@/lib/firestoreSchema";

const CHAINS: SupportedChain[] = ["ethereum", "base", "xlayer"];
const CATEGORIES: InterestCategory[] = ["ai", "gaming", "defi", "nft"];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { appName, chain, category, description, targetAudienceTags, budget, goal } = body ?? {};

  if (
    typeof appName !== "string" ||
    !appName.trim() ||
    !CHAINS.includes(chain) ||
    !CATEGORIES.includes(category) ||
    typeof description !== "string" ||
    !description.trim() ||
    !Array.isArray(targetAudienceTags) ||
    typeof budget !== "number" ||
    !Number.isFinite(budget) ||
    budget <= 0 ||
    typeof goal !== "string" ||
    !goal.trim()
  ) {
    return NextResponse.json({ error: "Invalid campaign payload" }, { status: 400 });
  }

  try {
    const db = getAdminFirestore();
    const ref = db.collection("campaigns").doc();
    const estimates = await computeCampaignEstimates(category, budget);

    const campaign: CampaignDoc = {
      id: ref.id,
      appName: appName.trim(),
      chain,
      category,
      description: description.trim(),
      targetAudienceTags: targetAudienceTags.filter((t: unknown): t is string => typeof t === "string"),
      budget,
      goal: goal.trim(),
      createdAt: Date.now(),
      status: "active",
      ...estimates,
    };

    await ref.set(campaign);

    // Bounded (see MAX_WALLETS_PER_CAMPAIGN_LAUNCH) — awaited so it
    // actually completes before this serverless invocation ends, rather
    // than a fire-and-forget that Vercel may kill mid-flight.
    await generateRecommendationsForCampaign(campaign);

    return NextResponse.json({ campaign });
  } catch (err) {
    console.error("campaign creation failed", err);
    return NextResponse.json({ error: "Failed to create campaign" }, { status: 500 });
  }
}

export async function GET() {
  const db = getAdminFirestore();
  // Sorted in memory rather than via Firestore orderBy() — see the same
  // note in app/api/recommendations/route.ts on avoiding a manually
  // created composite index for a collection this small.
  const snapshot = await db.collection("campaigns").where("status", "==", "active").get();
  const campaigns = (snapshot.docs.map((d) => d.data()) as CampaignDoc[])
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 50);

  return NextResponse.json({ campaigns });
}
