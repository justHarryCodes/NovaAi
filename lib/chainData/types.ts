import type { DataSource, SupportedChain } from "@/lib/firestoreSchema";

export interface TokenBalance {
  symbol: string;
  contractAddress: string;
  balance: number;
  decimals: number;
}

export interface NFTHolding {
  contractAddress: string;
  tokenId: string;
  name?: string;
}

export interface DeFiInteraction {
  contractAddress: string;
  protocolName?: string;
  txCount: number;
}

export interface WithSource<T> {
  data: T;
  source: DataSource;
}

export interface ChainDataProvider {
  readonly name: DataSource;
  readonly chain: SupportedChain;

  getWalletAge(address: string): Promise<WithSource<{ timestamp: number }> | null>;
  getTxCount(address: string): Promise<WithSource<{ count: number }> | null>;
  getGasSpent(address: string): Promise<WithSource<{ amountNative: number }> | null>;
  getTokenBalances(address: string): Promise<WithSource<{ tokens: TokenBalance[] }> | null>;
  getNFTHoldings(address: string): Promise<WithSource<{ nfts: NFTHolding[] }> | null>;
  getDeFiActivity(address: string): Promise<WithSource<{ interactions: DeFiInteraction[] }> | null>;
}

export type ChainDataMethod =
  | "getWalletAge"
  | "getTxCount"
  | "getGasSpent"
  | "getTokenBalances"
  | "getNFTHoldings"
  | "getDeFiActivity";
