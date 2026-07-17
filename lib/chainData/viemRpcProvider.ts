import { createPublicClient, http, formatUnits } from "viem";
import { xLayer } from "viem/chains";
import type {
  ChainDataProvider,
  DeFiInteraction,
  NFTHolding,
  TokenBalance,
  WithSource,
} from "./types";

// xLayer's default RPC (xlayerrpc.okx.com, from viem/chains) was
// unreachable/timing out in testing; xlayer.drpc.org responded reliably.
// Override via XLAYER_RPC_URL if a different endpoint works better in
// your deployment environment.
const RPC_URL = process.env.XLAYER_RPC_URL || "https://xlayer.drpc.org";

/**
 * Last-resort fallback for X Layer using a direct RPC connection.
 * Deliberately narrow: only current native balance and current tx count
 * are cheap to fetch this way. Full transaction history, token balances
 * beyond the native asset, and NFT holdings would require scanning every
 * block, which isn't viable for a single request — those methods return
 * null here rather than attempting an expensive/incomplete manual scan.
 */
export class ViemRPCProvider implements ChainDataProvider {
  readonly name = "viem-rpc" as const;
  readonly chain = "xlayer" as const;
  private readonly client = createPublicClient({
    chain: xLayer,
    transport: http(RPC_URL),
  });

  async getWalletAge(): Promise<WithSource<{ timestamp: number }> | null> {
    return null;
  }

  async getTxCount(
    address: string
  ): Promise<WithSource<{ count: number }> | null> {
    const count = await this.client.getTransactionCount({
      address: address as `0x${string}`,
    });
    return { data: { count }, source: this.name };
  }

  async getGasSpent(): Promise<WithSource<{ amountNative: number }> | null> {
    return null;
  }

  async getTokenBalances(
    address: string
  ): Promise<WithSource<{ tokens: TokenBalance[] }> | null> {
    const balanceWei = await this.client.getBalance({
      address: address as `0x${string}`,
    });

    const tokens: TokenBalance[] = [
      {
        symbol: xLayer.nativeCurrency.symbol,
        contractAddress: "native",
        balance: Number(formatUnits(balanceWei, xLayer.nativeCurrency.decimals)),
        decimals: xLayer.nativeCurrency.decimals,
      },
    ];

    return { data: { tokens }, source: this.name };
  }

  async getNFTHoldings(): Promise<WithSource<{ nfts: NFTHolding[] }> | null> {
    return null;
  }

  async getDeFiActivity(): Promise<
    WithSource<{ interactions: DeFiInteraction[] }> | null
  > {
    return null;
  }
}
