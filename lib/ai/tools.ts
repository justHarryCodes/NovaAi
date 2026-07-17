import { parseUnits, formatUnits } from "viem";
import { getPrices, searchCoin, getTrending, getGlobalMarket } from "@/lib/tools/coingecko";
import { getProtocolDetail, getTopChainsByTVL } from "@/lib/tools/defillama";
import { getFearGreedIndex } from "@/lib/tools/fearGreed";
import { resolveToken } from "@/lib/tools/tokenResolver";
import { getSwapQuote, isSwapSupportedChain } from "@/lib/tools/zeroEx";
import type { SupportedChain } from "@/lib/firestoreSchema";

export interface SwapProposal {
  chain: SupportedChain;
  sellToken: { address: string; symbol: string; amount: string; decimals: number };
  buyToken: { address: string; symbol: string; amount: string; decimals: number; minAmount: string };
  transaction: { to: string; data: string; value: string; gas: string | null };
  allowance: { spender: string; tokenAddress: string } | null;
  liquidityAvailable: boolean;
}

// OpenAI-compatible function-calling schemas (Groq's tool-calling API is
// OpenAI-compatible). Descriptions are what the model actually reads to
// decide when to call each tool — keep them concrete.
export const TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "get_crypto_price",
      description:
        "Get the current USD price and 24h change for one or more crypto assets by name or symbol (e.g. 'bitcoin', 'ETH', 'okb'). Use this whenever the user asks about a price, not a remembered number.",
      parameters: {
        type: "object",
        properties: {
          assets: {
            type: "array",
            items: { type: "string" },
            description: "Asset names or symbols, e.g. ['bitcoin', 'ethereum', 'okb']",
          },
        },
        required: ["assets"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_trending_coins",
      description: "Get the top coins currently trending on CoinGecko (by search volume).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_global_market_data",
      description:
        "Get overall crypto market stats: total market cap, total 24h volume, BTC dominance, market cap change.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_fear_greed_index",
      description: "Get the current Crypto Fear & Greed Index (market sentiment, 0-100).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_protocol_tvl",
      description:
        "Get a DeFi protocol's Total Value Locked (TVL) and per-chain breakdown from DefiLlama. Use the protocol's common lowercase slug, e.g. 'uniswap', 'aave-v3', 'lido'.",
      parameters: {
        type: "object",
        properties: {
          protocolSlug: { type: "string", description: "DefiLlama protocol slug" },
        },
        required: ["protocolSlug"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_top_chains_by_tvl",
      description: "Get the top blockchains ranked by real total DeFi TVL (DefiLlama).",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "How many chains to return, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_swap_quote",
      description:
        "Get a real, live swap quote (via 0x) for trading one token for another on Ethereum or Base — NOT X Layer, which 0x doesn't support yet. This only fetches a quote; it never executes anything. Presenting this to the user always requires their explicit confirmation via their own wallet before anything is sent onchain — never say the swap has happened.",
      parameters: {
        type: "object",
        properties: {
          chain: { type: "string", enum: ["ethereum", "base"], description: "Which chain to swap on" },
          sellAsset: { type: "string", description: "Symbol of the token to sell, e.g. 'ETH', 'USDC'" },
          buyAsset: { type: "string", description: "Symbol of the token to buy, e.g. 'USDC', 'WBTC'" },
          sellAmount: { type: "string", description: "Human-readable amount to sell, e.g. '0.5'" },
        },
        required: ["chain", "sellAsset", "buyAsset", "sellAmount"],
      },
    },
  },
] as const;

export interface ToolContext {
  walletAddress?: string;
}

export interface ToolResult {
  forModel: unknown;
  swapProposal?: SwapProposal;
}

async function callGetCryptoPrice(args: { assets: string[] }): Promise<ToolResult> {
  const ids: string[] = [];
  const idToQuery: Record<string, string> = {};
  for (const q of args.assets) {
    const matches = await searchCoin(q);
    if (matches[0]) {
      ids.push(matches[0].id);
      idToQuery[matches[0].id] = q;
    }
  }
  if (ids.length === 0) return { forModel: { error: "No matching assets found" } };

  const prices = await getPrices(ids);
  const byQuery = Object.fromEntries(
    Object.entries(prices).map(([id, v]) => [idToQuery[id] ?? id, v])
  );
  return { forModel: byQuery };
}

async function callGetSwapQuote(
  args: { chain: SupportedChain; sellAsset: string; buyAsset: string; sellAmount: string },
  context: ToolContext
): Promise<ToolResult> {
  if (!context.walletAddress) {
    return { forModel: { error: "No wallet connected — can't quote a swap without a taker address" } };
  }
  if (!isSwapSupportedChain(args.chain)) {
    return {
      forModel: {
        error: `0x doesn't support swaps on ${args.chain} yet. Only ethereum and base are supported.`,
      },
    };
  }

  const [sellToken, buyToken] = await Promise.all([
    resolveToken(args.sellAsset, args.chain),
    resolveToken(args.buyAsset, args.chain),
  ]);

  if (!sellToken) return { forModel: { error: `Could not find token "${args.sellAsset}" on ${args.chain}` } };
  if (!buyToken) return { forModel: { error: `Could not find token "${args.buyAsset}" on ${args.chain}` } };

  const sellAmountWei = parseUnits(args.sellAmount, sellToken.decimals).toString();

  const quote = await getSwapQuote({
    chain: args.chain,
    sellTokenAddress: sellToken.address,
    buyTokenAddress: buyToken.address,
    sellAmountWei,
    takerAddress: context.walletAddress,
  });

  if (!quote.liquidityAvailable) {
    return { forModel: { error: "No liquidity available for this pair/amount right now" } };
  }

  const buyAmountFormatted = formatUnits(BigInt(quote.buyAmount), buyToken.decimals);
  const minBuyAmountFormatted = formatUnits(BigInt(quote.minBuyAmount), buyToken.decimals);

  const swapProposal: SwapProposal = {
    chain: args.chain,
    sellToken: {
      address: sellToken.address,
      symbol: sellToken.symbol,
      amount: args.sellAmount,
      decimals: sellToken.decimals,
    },
    buyToken: {
      address: buyToken.address,
      symbol: buyToken.symbol,
      amount: buyAmountFormatted,
      minAmount: minBuyAmountFormatted,
      decimals: buyToken.decimals,
    },
    transaction: quote.transaction,
    allowance: quote.allowance
      ? { spender: quote.allowance.spender, tokenAddress: sellToken.address }
      : null,
    liquidityAvailable: true,
  };

  return {
    forModel: {
      sell: `${args.sellAmount} ${sellToken.symbol}`,
      buy: `~${buyAmountFormatted} ${buyToken.symbol}`,
      minimumReceived: `${minBuyAmountFormatted} ${buyToken.symbol}`,
      note: "Quote only — the user must confirm and sign in their own wallet for anything to execute.",
    },
    swapProposal,
  };
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  context: ToolContext
): Promise<ToolResult> {
  try {
    switch (name) {
      case "get_crypto_price":
        return await callGetCryptoPrice(args as { assets: string[] });
      case "get_trending_coins":
        return { forModel: await getTrending() };
      case "get_global_market_data":
        return { forModel: await getGlobalMarket() };
      case "get_fear_greed_index":
        return { forModel: await getFearGreedIndex() };
      case "get_protocol_tvl":
        return { forModel: await getProtocolDetail((args as { protocolSlug: string }).protocolSlug) };
      case "get_top_chains_by_tvl":
        return { forModel: await getTopChainsByTVL((args as { limit?: number }).limit) };
      case "get_swap_quote":
        return await callGetSwapQuote(
          args as { chain: SupportedChain; sellAsset: string; buyAsset: string; sellAmount: string },
          context
        );
      default:
        return { forModel: { error: `Unknown tool: ${name}` } };
    }
  } catch (err) {
    console.error(`Tool ${name} failed`, err);
    return { forModel: { error: err instanceof Error ? err.message : "Tool call failed" } };
  }
}
