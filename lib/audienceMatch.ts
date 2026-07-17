import { getAdminFirestore } from "./firebaseAdmin";
import type { InterestCategory } from "./firestoreSchema";

// A wallet "matches" a campaign's category when its score in that category
// clears this bar. One documented, reused threshold keeps audience
// matching, AI Inbox generation, and Nova's chat recommendations
// consistent with each other.
export const MATCH_SCORE_THRESHOLD = 50;

// Below this many real tracked recommendation outcomes for a category, we
// don't have enough signal to report a measured engagement rate — fall
// back to a labeled default instead of presenting noise as fact.
const MIN_SAMPLE_SIZE_FOR_REAL_ENGAGEMENT = 10;

// Documented placeholder: a commonly cited baseline click-through rate for
// targeted Web3/crypto campaigns, used only until real tracked engagement
// data accumulates. Always returned alongside `engagementIsDefault: true`
// so callers can label it honestly rather than presenting it as measured.
const DEFAULT_ENGAGEMENT_RATE = 0.04;

export interface CampaignEstimates {
  reachEstimate: number;
  engagementRateEstimate: number;
  engagementIsDefault: boolean;
  costPerReachedWalletEstimate: number;
}

export async function countMatchingWallets(category: InterestCategory): Promise<number> {
  const db = getAdminFirestore();
  const snapshot = await db
    .collection("walletProfiles")
    .where(`scores.${category}`, ">=", MATCH_SCORE_THRESHOLD)
    .count()
    .get();
  return snapshot.data().count;
}

async function computeEngagementRate(
  category: InterestCategory
): Promise<{ rate: number; isDefault: boolean }> {
  const db = getAdminFirestore();
  const snapshot = await db
    .collection("recommendations")
    .where("category", "==", category)
    .get();

  const total = snapshot.size;
  if (total < MIN_SAMPLE_SIZE_FOR_REAL_ENGAGEMENT) {
    return { rate: DEFAULT_ENGAGEMENT_RATE, isDefault: true };
  }

  const clicked = snapshot.docs.filter((d) => d.data().clicked === true).length;
  return { rate: clicked / total, isDefault: false };
}

export async function computeCampaignEstimates(
  category: InterestCategory,
  budget: number
): Promise<CampaignEstimates> {
  const [reachEstimate, engagement] = await Promise.all([
    countMatchingWallets(category),
    computeEngagementRate(category),
  ]);

  return {
    reachEstimate,
    engagementRateEstimate: engagement.rate,
    engagementIsDefault: engagement.isDefault,
    costPerReachedWalletEstimate: reachEstimate > 0 ? budget / reachEstimate : 0,
  };
}
