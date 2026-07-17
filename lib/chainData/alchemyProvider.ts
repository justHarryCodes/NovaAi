import { Alchemy, Network } from "alchemy-sdk";
import { alchemyRpc } from "./alchemyRpc";
import type {
  ChainDataProvider,
  DeFiInteraction,
  TokenBalance,
  WithSource,
} from "./types";
import type { SupportedChain } from "@/lib/firestoreSchema";

const NETWORK_BY_CHAIN: Record<"ethereum" | "base", Network> = {
  ethereum: Network.ETH_MAINNET,
  base: Network.BASE_MAINNET,
};

export class AlchemyProvider implements ChainDataProvider {
  readonly name = "alchemy" as const;
  readonly chain: SupportedChain;
  private readonly chainKey: "ethereum" | "base";
  private readonly apiKey: string;
  // Only used for the NFT namespace, which goes through Alchemy's REST
  // client rather than the broken ethers transport (see alchemyRpc.ts).
  private readonly alchemy: Alchemy;

  constructor(chain: "ethereum" | "base", apiKey: string) {
    this.chain = chain;
    this.chainKey = chain;
    this.apiKey = apiKey;
    this.alchemy = new Alchemy({ apiKey, network: NETWORK_BY_CHAIN[chain] });
  }

  private rpc<T>(method: string, params: unknown[]): Promise<T> {
    return alchemyRpc<T>(this.chainKey, this.apiKey, method, params);
  }

  async getWalletAge(
    address: string
  ): Promise<WithSource<{ timestamp: number }> | null> {
    const transfers = await this.rpc<{ transfers: { blockNum: string }[] }>(
      "alchemy_getAssetTransfers",
      [
        {
          fromBlock: "0x0",
          toAddress: address,
          excludeZeroValue: false,
          order: "asc",
          maxCount: "0x1",
          category: ["external", "internal", "erc20"],
        },
      ]
    );

    const earliest = transfers.transfers[0];
    if (!earliest?.blockNum) return null;

    const block = await this.rpc<{ timestamp: string } | null>(
      "eth_getBlockByNumber",
      [earliest.blockNum, false]
    );
    if (!block?.timestamp) return null;

    return {
      data: { timestamp: parseInt(block.timestamp, 16) * 1000 },
      source: this.name,
    };
  }

  async getTxCount(
    address: string
  ): Promise<WithSource<{ count: number }> | null> {
    const countHex = await this.rpc<string>("eth_getTransactionCount", [
      address,
      "latest",
    ]);
    return { data: { count: parseInt(countHex, 16) }, source: this.name };
  }

  async getGasSpent(
    address: string
  ): Promise<WithSource<{ amountNative: number }> | null> {
    // Approximate by summing gasUsed * effectiveGasPrice across the
    // sender's most recent outbound transactions.
    const transfers = await this.rpc<{ transfers: { hash: string }[] }>(
      "alchemy_getAssetTransfers",
      [
        {
          fromBlock: "0x0",
          fromAddress: address,
          excludeZeroValue: false,
          maxCount: "0x19",
          category: ["external"],
        },
      ]
    );

    if (transfers.transfers.length === 0) return null;

    let totalWei = BigInt(0);
    for (const transfer of transfers.transfers) {
      if (!transfer.hash) continue;
      const receipt = await this.rpc<
        { gasUsed: string; effectiveGasPrice: string } | null
      >("eth_getTransactionReceipt", [transfer.hash]);
      if (!receipt?.gasUsed || !receipt?.effectiveGasPrice) continue;
      totalWei += BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice);
    }

    return {
      data: { amountNative: Number(totalWei) / 1e18 },
      source: this.name,
    };
  }

  async getTokenBalances(
    address: string
  ): Promise<WithSource<{ tokens: TokenBalance[] }> | null> {
    const balances = await this.rpc<{
      tokenBalances: { contractAddress: string; tokenBalance: string }[];
    }>("alchemy_getTokenBalances", [address, "erc20"]);

    const nonZero = balances.tokenBalances.filter(
      (t) => t.tokenBalance && !/^0x0*$/.test(t.tokenBalance)
    );
    if (nonZero.length === 0) return null;

    const tokens: TokenBalance[] = [];
    for (const token of nonZero.slice(0, 25)) {
      const metadata = await this.rpc<{
        symbol?: string;
        decimals?: number;
      }>("alchemy_getTokenMetadata", [token.contractAddress]);
      const decimals = metadata.decimals ?? 18;
      const raw = BigInt(token.tokenBalance);
      tokens.push({
        symbol: metadata.symbol ?? "UNKNOWN",
        contractAddress: token.contractAddress,
        balance: Number(raw) / 10 ** decimals,
        decimals,
      });
    }

    return { data: { tokens }, source: this.name };
  }

  async getNFTHoldings(
    address: string
  ): Promise<WithSource<{ nfts: { contractAddress: string; tokenId: string; name?: string }[] }> | null> {
    const response = await this.alchemy.nft.getNftsForOwner(address, {
      pageSize: 50,
    });
    if (response.ownedNfts.length === 0) return null;

    const nfts = response.ownedNfts.map((nft) => ({
      contractAddress: nft.contract.address,
      tokenId: nft.tokenId,
      name: nft.name ?? nft.contract.name ?? undefined,
    }));

    return { data: { nfts }, source: this.name };
  }

  async getDeFiActivity(
    address: string
  ): Promise<WithSource<{ interactions: DeFiInteraction[] }> | null> {
    // Alchemy doesn't tag protocol names, so this surfaces raw
    // contract-interaction counts; lib/scoring.ts buckets them against a
    // curated tag list.
    const transfers = await this.rpc<{ transfers: { to: string | null }[] }>(
      "alchemy_getAssetTransfers",
      [
        {
          fromBlock: "0x0",
          fromAddress: address,
          excludeZeroValue: false,
          maxCount: "0x64",
          category: ["external", "erc20"],
        },
      ]
    );

    const contractCounts = new Map<string, number>();
    for (const transfer of transfers.transfers) {
      if (!transfer.to) continue;
      contractCounts.set(transfer.to, (contractCounts.get(transfer.to) ?? 0) + 1);
    }

    if (contractCounts.size === 0) return null;

    const interactions: DeFiInteraction[] = Array.from(
      contractCounts.entries()
    ).map(([contractAddress, txCount]) => ({ contractAddress, txCount }));

    return { data: { interactions }, source: this.name };
  }
}
