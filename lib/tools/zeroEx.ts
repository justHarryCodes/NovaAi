import type { SupportedChain } from "@/lib/firestoreSchema";

const BASE_URL = "https://api.0x.org";

// Verified against GET https://api.0x.org/swap/chains — 0x does not
// support X Layer (chainId 196) as of this writing.
const CHAIN_ID_BY_SUPPORTED_CHAIN: Partial<Record<SupportedChain, number>> = {
  ethereum: 1,
  base: 8453,
};

export interface SwapQuote {
  chain: SupportedChain;
  sellAmount: string;
  buyAmount: string;
  minBuyAmount: string;
  transaction: { to: string; data: string; value: string; gas: string | null; gasPrice: string };
  allowance: { spender: string } | null;
  liquidityAvailable: boolean;
}

export function isSwapSupportedChain(chain: SupportedChain): boolean {
  return chain in CHAIN_ID_BY_SUPPORTED_CHAIN;
}

export async function getSwapQuote(params: {
  chain: SupportedChain;
  sellTokenAddress: string;
  buyTokenAddress: string;
  sellAmountWei: string;
  takerAddress: string;
  slippageBps?: number;
}): Promise<SwapQuote> {
  const chainId = CHAIN_ID_BY_SUPPORTED_CHAIN[params.chain];
  if (!chainId) {
    throw new Error(`0x does not support swaps on ${params.chain}`);
  }

  const apiKey = process.env.ZERO_EX_API_KEY;
  if (!apiKey) throw new Error("ZERO_EX_API_KEY is not set");

  const url = new URL(`${BASE_URL}/swap/allowance-holder/quote`);
  url.searchParams.set("chainId", String(chainId));
  url.searchParams.set("sellToken", params.sellTokenAddress);
  url.searchParams.set("buyToken", params.buyTokenAddress);
  url.searchParams.set("sellAmount", params.sellAmountWei);
  url.searchParams.set("taker", params.takerAddress);
  url.searchParams.set("slippageBps", String(params.slippageBps ?? 100));

  const res = await fetch(url, {
    headers: { "0x-api-key": apiKey, "0x-version": "v2" },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`0x quote returned HTTP ${res.status}: ${body}`);
  }

  const data = await res.json();

  if (data.liquidityAvailable === false) {
    return {
      chain: params.chain,
      sellAmount: params.sellAmountWei,
      buyAmount: "0",
      minBuyAmount: "0",
      transaction: { to: "", data: "", value: "0", gas: null, gasPrice: "0" },
      allowance: null,
      liquidityAvailable: false,
    };
  }

  return {
    chain: params.chain,
    sellAmount: data.sellAmount,
    buyAmount: data.buyAmount,
    minBuyAmount: data.minBuyAmount,
    transaction: {
      to: data.transaction.to,
      data: data.transaction.data,
      value: data.transaction.value,
      gas: data.transaction.gas,
      gasPrice: data.transaction.gasPrice,
    },
    allowance: data.issues?.allowance ? { spender: data.issues.allowance.spender } : null,
    liquidityAvailable: true,
  };
}
