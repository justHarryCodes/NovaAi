import { searchCoin, getCoinDetail } from "./coingecko";
import type { SupportedChain } from "@/lib/firestoreSchema";

// 0x API's convention for "the chain's native asset" in a swap.
export const NATIVE_TOKEN_SENTINEL = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

// CoinGecko's asset-platform ids (verified via /api/v3/asset_platforms).
const CHAIN_TO_COINGECKO_PLATFORM: Record<SupportedChain, string> = {
  ethereum: "ethereum",
  base: "base",
  xlayer: "x-layer",
};

const NATIVE_SYMBOL_BY_CHAIN: Record<SupportedChain, string> = {
  ethereum: "ETH",
  base: "ETH",
  xlayer: "OKB",
};

export interface ResolvedToken {
  address: string;
  decimals: number;
  symbol: string;
  isNative: boolean;
}

/**
 * Resolves a token symbol/name to a real, chain-specific contract address
 * using CoinGecko's verified per-platform contract data — never a
 * hand-maintained address list. Returns null (not a guess) if the token
 * isn't found or isn't deployed on the requested chain.
 */
export async function resolveToken(
  symbolOrId: string,
  chain: SupportedChain
): Promise<ResolvedToken | null> {
  const normalized = symbolOrId.trim().toUpperCase();

  if (normalized === NATIVE_SYMBOL_BY_CHAIN[chain]) {
    return { address: NATIVE_TOKEN_SENTINEL, decimals: 18, symbol: normalized, isNative: true };
  }

  const matches = await searchCoin(symbolOrId);
  const exactMatch = matches.find((m) => m.symbol.toUpperCase() === normalized) ?? matches[0];
  if (!exactMatch) return null;

  const detail = await getCoinDetail(exactMatch.id);
  const platform = CHAIN_TO_COINGECKO_PLATFORM[chain];
  const platformDetail = detail.detailPlatforms[platform];
  if (!platformDetail?.contract_address) return null;

  return {
    address: platformDetail.contract_address,
    decimals: platformDetail.decimal_place,
    symbol: detail.symbol.toUpperCase(),
    isNative: false,
  };
}
