import { getAdminFirestore } from "./firebaseAdmin";
import { callGroq } from "./ai/groq";
import { callGemini } from "./ai/gemini";
import { MATCH_SCORE_THRESHOLD } from "./audienceMatch";
import { sendPushToWallet } from "./push/sendPush";
import type { CampaignDoc, RecommendationDoc, WalletProfileDoc } from "./firestoreSchema";

// Bounds on synchronous AI-explanation generation so a single request
// (campaign launch, or a wallet analysis) stays fast and cheap. Wider
// coverage happens gradually as more wallets get analyzed / more
// campaigns launch, rather than one request trying to cover everything.
const MAX_WALLETS_PER_CAMPAIGN_LAUNCH = 10;
const MAX_CAMPAIGNS_PER_WALLET = 4;

const EXPLANATION_SYSTEM_PROMPT =
  "You are Nova, writing a short 'why this matches you' explanation for a Web3 app recommendation. " +
  "In 1-2 concrete sentences, reference the wallet's actual score/activity for that category — no generic filler, no preamble.";

function recommendationId(walletAddress: string, campaignId: string): string {
  return `${walletAddress.toLowerCase()}_${campaignId}`;
}

async function generateExplanation(
  profile: WalletProfileDoc,
  campaign: CampaignDoc
): Promise<string> {
  const prompt = `Wallet: active on ${profile.activeChains.join(", ") || "no chains yet"}; ${campaign.category} score is ${profile.scores[campaign.category]}/100.
Campaign: "${campaign.appName}" on ${campaign.chain}, category=${campaign.category}. Description: ${campaign.description}
Write the 1-2 sentence match explanation now.`;

  try {
    return await callGroq(EXPLANATION_SYSTEM_PROMPT, [{ role: "user", content: prompt }]);
  } catch (err) {
    console.warn("Groq explanation failed, falling back to Gemini", err);
    return await callGemini(EXPLANATION_SYSTEM_PROMPT, [{ role: "user", content: prompt }]);
  }
}

async function upsertRecommendation(
  profile: WalletProfileDoc,
  campaign: CampaignDoc
): Promise<void> {
  const db = getAdminFirestore();
  const id = recommendationId(profile.address, campaign.id);
  const ref = db.collection("recommendations").doc(id);

  const existing = await ref.get();
  if (existing.exists) return; // already matched — don't re-spend an AI call

  const explanation = await generateExplanation(profile, campaign);
  const doc: RecommendationDoc = {
    walletAddress: profile.address.toLowerCase(),
    campaignId: campaign.id,
    appName: campaign.appName,
    chain: campaign.chain,
    category: campaign.category,
    matchScore: profile.scores[campaign.category],
    explanation,
    explanationGeneratedAt: Date.now(),
    viewed: false,
    clicked: false,
    createdAt: Date.now(),
  };

  await ref.set(doc);

  // Awaited (not fire-and-forget) so it actually completes on Vercel,
  // which can freeze a serverless function right after its response is
  // sent — same reasoning as the other background work in this file.
  await sendPushToWallet(profile.address, {
    title: "New match in your AI Inbox",
    body: `${campaign.appName} is a ${doc.matchScore}% match — ${campaign.description}`,
    url: "/dashboard",
  }).catch((err) => console.warn("push notification failed for new recommendation", err));
}

/** Active campaigns whose category the wallet clears the match threshold in, best match first. */
export async function getMatchingCampaigns(profile: WalletProfileDoc): Promise<CampaignDoc[]> {
  const db = getAdminFirestore();
  const snapshot = await db.collection("campaigns").where("status", "==", "active").get();

  return snapshot.docs
    .map((d) => d.data() as CampaignDoc)
    .filter((c) => profile.scores[c.category] >= MATCH_SCORE_THRESHOLD)
    .sort((a, b) => profile.scores[b.category] - profile.scores[a.category]);
}

/** Called after a wallet is analyzed — matches it against currently active campaigns. */
export async function generateRecommendationsForWallet(profile: WalletProfileDoc): Promise<void> {
  const matching = (await getMatchingCampaigns(profile)).slice(0, MAX_CAMPAIGNS_PER_WALLET);
  await Promise.all(matching.map((c) => upsertRecommendation(profile, c)));
}

/** Called after a campaign is submitted — matches it against already-analyzed wallets. */
export async function generateRecommendationsForCampaign(campaign: CampaignDoc): Promise<void> {
  const db = getAdminFirestore();
  const snapshot = await db
    .collection("walletProfiles")
    .where(`scores.${campaign.category}`, ">=", MATCH_SCORE_THRESHOLD)
    .limit(MAX_WALLETS_PER_CAMPAIGN_LAUNCH)
    .get();

  const profiles = snapshot.docs.map((d) => d.data() as WalletProfileDoc);
  await Promise.all(profiles.map((p) => upsertRecommendation(p, campaign)));
}
