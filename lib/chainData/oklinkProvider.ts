import type {
  ChainDataProvider,
  DeFiInteraction,
  NFTHolding,
  TokenBalance,
  WithSource,
} from "./types";

const BASE_URL = "https://www.oklink.com/api/v5/explorer";
const CHAIN_SHORT_NAME = "xlayer";

interface OKLinkEnvelope<T> {
  code: string;
  msg: string;
  data: T[];
}

interface AddressSummaryData {
  balance: string;
  transactionCount: string;
  firstTransactionTime: string;
  lastTransactionTime: string;
}

interface TokenBalanceItem {
  symbol: string;
  tokenContractAddress: string;
  holdingAmount: string;
  precision?: string;
}

interface TokenBalanceData {
  tokenList: TokenBalanceItem[];
}

interface TransactionListItem {
  txFee: string;
}

interface TransactionListData {
  transactionLists: TransactionListItem[];
}

/**
 * OKLink X Layer OpenAPI provider. Field mappings for `address-summary`
 * are confirmed against OKLink's published Go SDK (chain-explorer-api).
 * The `token-balance` and `transaction-list` endpoint paths/fields follow
 * the same naming convention but haven't been exercised against a live
 * API key yet — verify response shapes on first real call and adjust the
 * parsing below if OKLink's actual schema differs. Any unexpected shape
 * degrades to `null` rather than a fabricated value.
 */
export class XLayerOKLinkProvider implements ChainDataProvider {
  readonly name = "oklink" as const;
  readonly chain = "xlayer" as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async request<T>(
    path: string,
    params: Record<string, string>
  ): Promise<T | null> {
    const url = new URL(`${BASE_URL}${path}`);
    url.searchParams.set("chainShortName", CHAIN_SHORT_NAME);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const res = await fetch(url, {
      headers: { "Ok-Access-Key": this.apiKey },
    });

    if (!res.ok) {
      console.warn(`OKLink ${path} returned HTTP ${res.status}`);
      return null;
    }

    const json = (await res.json()) as OKLinkEnvelope<T>;
    if (json.code !== "0" || !json.data?.[0]) {
      console.warn(`OKLink ${path} returned code ${json.code}: ${json.msg}`);
      return null;
    }

    return json.data[0];
  }

  private async getSummary(address: string): Promise<AddressSummaryData | null> {
    return this.request<AddressSummaryData>("/address/address-summary", {
      address,
    });
  }

  async getWalletAge(
    address: string
  ): Promise<WithSource<{ timestamp: number }> | null> {
    const summary = await this.getSummary(address);
    const ts = summary?.firstTransactionTime;
    if (!ts) return null;
    return { data: { timestamp: Number(ts) }, source: this.name };
  }

  async getTxCount(
    address: string
  ): Promise<WithSource<{ count: number }> | null> {
    const summary = await this.getSummary(address);
    if (!summary?.transactionCount) return null;
    return { data: { count: Number(summary.transactionCount) }, source: this.name };
  }

  async getGasSpent(
    address: string
  ): Promise<WithSource<{ amountNative: number }> | null> {
    const data = await this.request<TransactionListData>(
      "/address/transaction-list",
      { address, limit: "50" }
    );
    const txs = data?.transactionLists;
    if (!txs || txs.length === 0) return null;

    const totalNative = txs.reduce(
      (sum, tx) => sum + (Number(tx.txFee) || 0),
      0
    );
    return { data: { amountNative: totalNative }, source: this.name };
  }

  async getTokenBalances(
    address: string
  ): Promise<WithSource<{ tokens: TokenBalance[] }> | null> {
    const data = await this.request<TokenBalanceData>(
      "/address/token-balance",
      { address }
    );
    const list = data?.tokenList;
    if (!list || list.length === 0) return null;

    const tokens: TokenBalance[] = list.map((t) => ({
      symbol: t.symbol,
      contractAddress: t.tokenContractAddress,
      balance: Number(t.holdingAmount) || 0,
      decimals: Number(t.precision) || 18,
    }));

    return { data: { tokens }, source: this.name };
  }

  async getNFTHoldings(
    _address: string
  ): Promise<WithSource<{ nfts: NFTHolding[] }> | null> {
    // OKLink's X Layer OpenAPI does not currently expose an NFT-holdings
    // endpoint — honestly report unavailable rather than guessing.
    return null;
  }

  async getDeFiActivity(
    _address: string
  ): Promise<WithSource<{ interactions: DeFiInteraction[] }> | null> {
    // No protocol-tagged DeFi endpoint on OKLink's X Layer OpenAPI today.
    return null;
  }
}
