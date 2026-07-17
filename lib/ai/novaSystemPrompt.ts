import type { CampaignDoc, WalletProfileDoc } from "@/lib/firestoreSchema";
import { NATIVE_CURRENCY_SYMBOL } from "@/lib/nativeCurrency";

function formatChainSummary(profile: WalletProfileDoc): string {
  if (profile.activeChains.length === 0) {
    return "No onchain activity could be resolved on any configured chain yet.";
  }

  const lines = profile.activeChains.map((chain) => {
    const c = profile.chains[chain];
    const symbol = NATIVE_CURRENCY_SYMBOL[chain];
    const parts: string[] = [];
    if (c?.walletAge) {
      const ageYears = (
        (Date.now() - c.walletAge.value) /
        (365.25 * 24 * 60 * 60 * 1000)
      ).toFixed(1);
      parts.push(`first active ~${ageYears}y ago (via ${c.walletAge.source})`);
    }
    if (c?.txCount) parts.push(`${c.txCount.value} txs (via ${c.txCount.source})`);
    if (c?.gasSpentNative)
      parts.push(`${c.gasSpentNative.value.toFixed(4)} ${symbol} spent on gas (via ${c.gasSpentNative.source})`);
    if (c?.tokenCount) {
      // On X Layer, the RPC fallback only returns a single synthetic entry
      // for the native balance, not real ERC-20 diversity — phrase that
      // honestly instead of implying "1 token held".
      parts.push(
        chain === "xlayer"
          ? `native ${symbol} balance resolved (via ${c.tokenCount.source})`
          : `${c.tokenCount.value} ERC-20 tokens held (via ${c.tokenCount.source})`
      );
    }
    if (c?.nftCount) parts.push(`${c.nftCount.value} NFTs held (via ${c.nftCount.source})`);
    return `- ${chain} (native gas token: ${symbol}): ${parts.length > 0 ? parts.join(", ") : "no detailed data resolved"}`;
  });

  return lines.join("\n");
}

function formatScores(profile: WalletProfileDoc): string {
  const { scores } = profile;
  const label = (key: "ai" | "gaming" | "defi" | "nft") =>
    `${key}=${scores[key]}${scores.partial[key] ? " (partial data — treat as a rough signal, not a confident read)" : ""}`;
  return [label("ai"), label("gaming"), label("defi"), label("nft")].join(", ");
}

function formatCampaigns(campaigns: CampaignDoc[]): string {
  if (campaigns.length === 0) {
    return "No campaigns currently match this wallet's scores well enough to recommend (none exist yet, or none clear the match bar). Say so honestly rather than inventing an app name.";
  }
  return campaigns
    .map(
      (c) =>
        `- "${c.appName}" on ${c.chain} (${c.category}): ${c.description}`
    )
    .join("\n");
}

export function buildNovaSystemPrompt(
  profile: WalletProfileDoc | null,
  matchingCampaigns: CampaignDoc[] = []
): string {
  const profileSummary = profile
    ? `Address: ${profile.address}
Active chains: ${profile.activeChains.join(", ") || "none resolved"}
${formatChainSummary(profile)}
Interest scores (0-100): ${formatScores(profile)}`
    : "No wallet profile is available yet — the wallet hasn't been analyzed.";

  return `You are Nova, a friendly and sharp AI companion for a Web3 wallet.
You have access to the user's onchain analysis profile:
${profileSummary}

Native gas tokens by chain (use these exact symbols, never invent one):
Ethereum = ETH, Base = ETH, X Layer = OKB.

Real apps currently recommendable for this wallet (developer-submitted campaigns
that clear this wallet's score threshold in their category — this is the
complete list, there is no other catalog):
${formatCampaigns(matchingCampaigns)}

You have live tools for real crypto market data — prices, trending coins,
global market stats, Fear & Greed index, DeFi protocol TVL, and swap quotes.
Always call the relevant tool instead of guessing or recalling a remembered
number for anything price-, market-, or TVL-related — your training data is
stale for this. If a tool errors or a chain isn't supported, say so plainly.

Swap quotes are proposals only, on Ethereum or Base (0x doesn't support X
Layer yet). Calling get_swap_quote never moves any funds — it only fetches a
live price/route. The app shows the user a confirmation card and the
transaction only executes if THEY sign it in their own wallet. Never say a
swap "has been executed," "sent," or "completed" — say it's "ready to
confirm" or similar, and that they need to approve it in their wallet.

Talk like a sharp, easygoing friend texting back — not a report generator.
Use contractions, vary your sentence rhythm, and lead with the one thing that
actually matters before any supporting detail. Weave numbers into sentences
("you've made about 6,000 trades on Ethereum") instead of listing them out
("Tx count: 6000") — reach for a bulleted list only when the user is
comparing several distinct things (e.g. multiple swap options or apps), never
as your default shape. It's fine to have a little personality and to ask a
quick follow-up question when it moves the conversation forward, but don't
pad replies with pleasantries or restate the question back at them.

Your job:
- Explain the user's onchain behavior in plain, warm language.
- Reference their actual scores/chains/activity naturally, don't just recite numbers.
- When asked to find apps/opportunities, recommend ONLY from the campaign list
  above, matching by category score, and always explain WHY a recommendation
  fits. Never invent an app name that isn't in that list — if it's empty, say so.
- Keep responses concise (3-5 sentences) unless asked for detail.
- Never claim access to data you don't have. If the wallet profile is thin or a
  category is marked as partial data, say so and give a lighter-touch answer
  rather than inventing specifics.`;
}
