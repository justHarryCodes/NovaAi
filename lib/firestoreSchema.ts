// Firestore collection schema for Nova.
// walletProfiles/{walletAddress} — Phase 2.
// campaigns/{campaignId} — Phase 4, developer-submitted, drives Nova's real
// app recommendations (there is no static app catalog).
// recommendations/{walletAddress}_{campaignId} — Phase 4 AI Inbox: a
// persisted match between a wallet and a campaign, with a cached AI
// explanation and real viewed/clicked engagement tracking.
// conversations/{conversationId} — chat history, only written for wallets
// that opted into SIWE sign-in (see lib/auth/). Anonymous/connected-only
// use never touches this collection — chat stays ephemeral for them.
// pushSubscriptions/{walletAddress} — Web Push subscriptions (one wallet
// can have several, one per device/browser it enabled notifications on).

export type DataSource = "alchemy" | "oklink" | "viem-rpc" | "unavailable";

export interface SourcedValue<T> {
  value: T;
  source: DataSource;
}

export type SupportedChain = "ethereum" | "base" | "xlayer";

export interface InterestScores {
  ai: number;
  gaming: number;
  defi: number;
  nft: number;
  // Which categories were computed from complete data vs. a partial/missing source.
  partial: Partial<Record<keyof Omit<InterestScores, "partial">, boolean>>;
}

export interface ChainSummary {
  walletAge?: SourcedValue<number>; // unix timestamp (ms) of earliest observed activity
  txCount?: SourcedValue<number>;
  gasSpentNative?: SourcedValue<number>;
  tokenCount?: SourcedValue<number>;
  nftCount?: SourcedValue<number>;
}

export interface WalletProfileDoc {
  address: string;
  // Per-chain breakdown, each field individually source-tagged — kept
  // separate rather than collapsed into one aggregate number, since a
  // single "source" label can't honestly describe a value blended from
  // multiple providers across multiple chains.
  chains: Partial<Record<SupportedChain, ChainSummary>>;
  activeChains: SupportedChain[];
  totalTxCount: number; // sum of resolved per-chain tx counts (see `chains` for provenance)
  oldestWalletAgeTimestamp?: number; // min of resolved per-chain wallet ages
  scores: InterestScores;
  aiExplanation?: string;
  aiExplanationGeneratedAt?: number;
  updatedAt: number;
}

export type InterestCategory = "ai" | "gaming" | "defi" | "nft";

export interface CampaignDoc {
  id: string;
  appName: string;
  chain: SupportedChain;
  category: InterestCategory;
  description: string;
  targetAudienceTags: string[];
  budget: number;
  goal: string;
  createdAt: number;
  status: "active";
  // Computed at submission time — see lib/audienceMatch.ts for the formula.
  reachEstimate: number; // real count of walletProfiles matching this campaign's category threshold
  engagementRateEstimate: number; // 0-1; real historical rate once enough data exists, otherwise a labeled default
  engagementIsDefault: boolean; // true until >= MIN_SAMPLE_SIZE real recommendation outcomes exist for this category
  costPerReachedWalletEstimate: number; // budget / reachEstimate (real division of user-provided budget), 0 if reach is 0
}

export interface RecommendationDoc {
  walletAddress: string;
  campaignId: string;
  // Denormalized from the campaign at generation time so the dashboard can
  // render the inbox without an extra read per item.
  appName: string;
  chain: SupportedChain;
  category: InterestCategory;
  matchScore: number; // the wallet's score (0-100) in the campaign's category at generation time
  explanation: string; // AI-generated "why this matches you", cached
  explanationGeneratedAt: number;
  viewed: boolean;
  clicked: boolean;
  createdAt: number;
}

export interface ConversationDoc {
  id: string;
  walletAddress: string;
  title: string; // derived from the first user message
  // swapProposal is loosely typed here (vs. lib/ai/tools.ts's SwapProposal)
  // to avoid a schema-file -> ai-domain import cycle; it's opaque history —
  // only the live turn's proposal is ever actionable, a reloaded one is
  // display-only since its quote may be stale.
  messages: {
    role: "user" | "assistant";
    content: string;
    swapProposal?: unknown;
  }[];
  createdAt: number;
  updatedAt: number;
}

export interface PushSubscriptionEntry {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: number;
}

export interface PushSubscriptionsDoc {
  walletAddress: string;
  subscriptions: PushSubscriptionEntry[];
}
