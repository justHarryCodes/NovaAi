import { callGroq } from "./groq";
import { callGemini } from "./gemini";
import { NATIVE_CURRENCY_SYMBOL } from "@/lib/nativeCurrency";
import type { WalletProfileDoc } from "@/lib/firestoreSchema";

const SYSTEM_PROMPT =
  "You are Nova, writing the summary paragraph for a wallet's onchain intelligence " +
  "profile. In 3-4 sentences, describe the wallet's activity and interests in plain, " +
  "warm language, referencing real numbers naturally. If a score is marked partial, " +
  "caveat it lightly instead of stating it as fact. No preamble, no headers.";

function describeProfile(profile: WalletProfileDoc): string {
  const chainLines = profile.activeChains.map((chain) => {
    const c = profile.chains[chain];
    const symbol = NATIVE_CURRENCY_SYMBOL[chain];
    const parts: string[] = [];
    if (c?.txCount) parts.push(`${c.txCount.value} txs`);
    if (c?.gasSpentNative) parts.push(`${c.gasSpentNative.value.toFixed(4)} ${symbol} gas spent`);
    if (c?.tokenCount) parts.push(`${c.tokenCount.value} tokens`);
    if (c?.nftCount) parts.push(`${c.nftCount.value} NFTs`);
    return `${chain}: ${parts.join(", ") || "no detailed data"}`;
  });

  const { scores } = profile;
  const scoreLine = (["ai", "gaming", "defi", "nft"] as const)
    .map((k) => `${k}=${scores[k]}${scores.partial[k] ? " (partial)" : ""}`)
    .join(", ");

  return `Active chains: ${profile.activeChains.join(", ") || "none"}
${chainLines.join("\n")}
Scores: ${scoreLine}`;
}

export async function generateProfileExplanation(profile: WalletProfileDoc): Promise<string> {
  const prompt = `Write the summary paragraph for this wallet profile:\n${describeProfile(profile)}`;

  try {
    return await callGroq(SYSTEM_PROMPT, [{ role: "user", content: prompt }]);
  } catch (err) {
    console.warn("Groq profile explanation failed, falling back to Gemini", err);
    return await callGemini(SYSTEM_PROMPT, [{ role: "user", content: prompt }]);
  }
}
