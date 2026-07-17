import { getAdminFirestore } from "./firebaseAdmin";
import { resolveChainData, type ResolvedChainData } from "./chainData/resolveChainData";
import { computeScores } from "./scoring";
import { generateRecommendationsForWallet } from "./recommendations";
import { generateProfileExplanation } from "./ai/generateProfileExplanation";
import type { ChainSummary, SupportedChain, WalletProfileDoc } from "./firestoreSchema";

const CHAINS: SupportedChain[] = ["ethereum", "base", "xlayer"];
const STALE_MS = 24 * 60 * 60 * 1000;

function toChainSummary(data: ResolvedChainData): ChainSummary {
  const summary: ChainSummary = {};

  if (data.getWalletAge) {
    summary.walletAge = {
      value: data.getWalletAge.data.timestamp,
      source: data.getWalletAge.source,
    };
  }
  if (data.getTxCount) {
    summary.txCount = { value: data.getTxCount.data.count, source: data.getTxCount.source };
  }
  if (data.getGasSpent) {
    summary.gasSpentNative = {
      value: data.getGasSpent.data.amountNative,
      source: data.getGasSpent.source,
    };
  }
  if (data.getTokenBalances) {
    summary.tokenCount = {
      value: data.getTokenBalances.data.tokens.length,
      source: data.getTokenBalances.source,
    };
  }
  if (data.getNFTHoldings) {
    summary.nftCount = {
      value: data.getNFTHoldings.data.nfts.length,
      source: data.getNFTHoldings.source,
    };
  }

  return summary;
}

export async function analyzeWallet(address: string): Promise<WalletProfileDoc> {
  const resolvedPerChain = await Promise.all(
    CHAINS.map(async (chain) => [chain, await resolveChainData(address, chain)] as const)
  );

  const dataByChain = Object.fromEntries(resolvedPerChain) as Record<
    SupportedChain,
    ResolvedChainData
  >;

  const chains: Partial<Record<SupportedChain, ChainSummary>> = {};
  const activeChains: SupportedChain[] = [];

  for (const chain of CHAINS) {
    const data = dataByChain[chain];
    if (Object.keys(data).length === 0) continue;
    chains[chain] = toChainSummary(data);
    activeChains.push(chain);
  }

  const ageValues = Object.values(chains)
    .map((c) => c?.walletAge?.value)
    .filter((v): v is number => v !== undefined);
  const oldestWalletAgeTimestamp = ageValues.length > 0 ? Math.min(...ageValues) : undefined;

  const totalTxCount = Object.values(chains).reduce(
    (sum, c) => sum + (c?.txCount?.value ?? 0),
    0
  );

  const scores = computeScores(dataByChain);

  const profile: WalletProfileDoc = {
    address,
    chains,
    activeChains,
    totalTxCount,
    ...(oldestWalletAgeTimestamp !== undefined ? { oldestWalletAgeTimestamp } : {}),
    scores,
    updatedAt: Date.now(),
  };

  // Generated once per fresh analysis (not on every profile-page visit) —
  // this *is* the "profile changed materially" event; reads elsewhere just
  // serve the cached field.
  try {
    profile.aiExplanation = await generateProfileExplanation(profile);
    profile.aiExplanationGeneratedAt = Date.now();
  } catch (err) {
    console.error("generateProfileExplanation failed", err);
  }

  const db = getAdminFirestore();
  await db.collection("walletProfiles").doc(address.toLowerCase()).set(profile);

  // Bounded (see MAX_CAMPAIGNS_PER_WALLET) — awaited so it actually
  // completes within this request rather than a fire-and-forget that
  // Vercel may kill once the response is sent.
  await generateRecommendationsForWallet(profile).catch((err) =>
    console.error("generateRecommendationsForWallet failed", err)
  );

  return profile;
}

export async function getCachedOrFreshProfile(address: string): Promise<WalletProfileDoc> {
  const db = getAdminFirestore();
  const ref = db.collection("walletProfiles").doc(address.toLowerCase());
  const snapshot = await ref.get();

  if (snapshot.exists) {
    const profile = snapshot.data() as WalletProfileDoc;
    if (Date.now() - profile.updatedAt < STALE_MS) {
      return profile;
    }
  }

  return analyzeWallet(address);
}
