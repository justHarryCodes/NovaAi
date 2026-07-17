import { AlchemyProvider } from "./alchemyProvider";
import { XLayerOKLinkProvider } from "./oklinkProvider";
import { ViemRPCProvider } from "./viemRpcProvider";
import type { ChainDataMethod, ChainDataProvider } from "./types";
import type { SupportedChain } from "@/lib/firestoreSchema";

const METHODS: ChainDataMethod[] = [
  "getWalletAge",
  "getTxCount",
  "getGasSpent",
  "getTokenBalances",
  "getNFTHoldings",
  "getDeFiActivity",
];

export type ResolvedChainData = {
  [K in ChainDataMethod]?: Awaited<ReturnType<ChainDataProvider[K]>>;
};

function getProvidersForChain(chain: SupportedChain): ChainDataProvider[] {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  const oklinkKey = process.env.OKLINK_API_KEY;

  if (chain === "ethereum" || chain === "base") {
    if (!alchemyKey) return [];
    return [new AlchemyProvider(chain, alchemyKey)];
  }

  const providers: ChainDataProvider[] = [];
  if (oklinkKey) providers.push(new XLayerOKLinkProvider(oklinkKey));
  providers.push(new ViemRPCProvider());
  return providers;
}

/**
 * Tries each provider for the chain in priority order, per data method.
 * A method only falls through to the next provider when the current one
 * returns null (no data) or throws (call failed) — a resolved value wins
 * immediately and the loop moves to the next method. Fields no provider
 * could resolve are simply absent from the result, never defaulted.
 */
export async function resolveChainData(
  address: string,
  chain: SupportedChain
): Promise<ResolvedChainData> {
  const providers = getProvidersForChain(chain);
  const result: ResolvedChainData = {};

  for (const method of METHODS) {
    for (const provider of providers) {
      try {
        const fn = provider[method].bind(provider) as (
          address: string
        ) => Promise<unknown>;
        const value = await fn(address);
        if (value !== null) {
          (result as Record<ChainDataMethod, unknown>)[method] = value;
          break;
        }
      } catch (err) {
        console.warn(
          `${provider.constructor.name}.${method} failed for ${chain}, trying next provider`,
          err
        );
      }
    }
  }

  return result;
}
