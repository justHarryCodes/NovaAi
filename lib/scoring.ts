import contractTags from "@/data/contractTags.json";
import type { ResolvedChainData } from "./chainData/resolveChainData";
import type { InterestScores, SupportedChain } from "./firestoreSchema";

type TaggedCategory = "ai" | "gaming" | "defi";

const TAG_MAP = contractTags as unknown as Record<
  SupportedChain,
  Record<TaggedCategory, Record<string, string>>
>;

function tagFor(chain: SupportedChain, contractAddress: string): TaggedCategory | null {
  const chainTags = TAG_MAP[chain];
  if (!chainTags) return null;
  const lower = contractAddress.toLowerCase();
  for (const category of ["ai", "gaming", "defi"] as TaggedCategory[]) {
    if (chainTags[category]?.[lower]) return category;
  }
  return null;
}

// Simple, documented heuristic: holding 3 distinct tagged tokens in a
// category maxes out that category's score. Real signal (actual token
// custody / NFT custody / contract interactions), heuristic weighting.
const POINTS_PER_TAGGED_TOKEN = 34;
const POINTS_PER_NFT = 10;
const MAX_INTERACTION_BONUS = 30;
const POINTS_PER_DEFI_INTERACTION = 2;

/**
 * Computes 0-100 interest scores from real resolved chain data. Any
 * category whose underlying data source never resolved on any chain is
 * scored 0 and flagged `partial: true` so callers (Nova's chat, the
 * dashboard) can caveat it honestly instead of presenting a confident
 * number backed by nothing.
 */
export function computeScores(
  perChain: Partial<Record<SupportedChain, ResolvedChainData>>
): InterestScores {
  const tagCounts: Record<TaggedCategory, number> = { ai: 0, gaming: 0, defi: 0 };
  let nftCount = 0;
  let defiInteractionCount = 0;

  let sawTokenBalances = false;
  let sawNftHoldings = false;
  let sawDeFiActivity = false;

  for (const chain of Object.keys(perChain) as SupportedChain[]) {
    const data = perChain[chain];
    if (!data) continue;

    const tokens = data.getTokenBalances?.data.tokens;
    if (tokens) {
      sawTokenBalances = true;
      for (const token of tokens) {
        const category = tagFor(chain, token.contractAddress);
        if (category) tagCounts[category] += 1;
      }
    }

    const nfts = data.getNFTHoldings?.data.nfts;
    if (nfts) {
      sawNftHoldings = true;
      nftCount += nfts.length;
    }

    const interactions = data.getDeFiActivity?.data.interactions;
    if (interactions) {
      sawDeFiActivity = true;
      defiInteractionCount += interactions.reduce((sum, i) => sum + i.txCount, 0);
    }
  }

  const interactionBonus = Math.min(
    MAX_INTERACTION_BONUS,
    defiInteractionCount * POINTS_PER_DEFI_INTERACTION
  );

  return {
    ai: Math.min(100, tagCounts.ai * POINTS_PER_TAGGED_TOKEN),
    gaming: Math.min(100, tagCounts.gaming * POINTS_PER_TAGGED_TOKEN),
    defi: Math.min(100, tagCounts.defi * POINTS_PER_TAGGED_TOKEN + interactionBonus),
    nft: Math.min(100, nftCount * POINTS_PER_NFT),
    partial: {
      ai: !sawTokenBalances,
      gaming: !sawTokenBalances,
      defi: !sawTokenBalances && !sawDeFiActivity,
      nft: !sawNftHoldings,
    },
  };
}
