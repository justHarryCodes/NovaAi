const BASE_URL = "https://api.coingecko.com/api/v3";

async function cgFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`CoinGecko ${path} returned HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function getPrices(
  ids: string[],
  vsCurrency = "usd"
): Promise<Record<string, { price: number; change24h: number | null }>> {
  const data = await cgFetch<Record<string, Record<string, number>>>(
    `/simple/price?ids=${encodeURIComponent(ids.join(","))}&vs_currencies=${vsCurrency}&include_24hr_change=true`
  );

  const out: Record<string, { price: number; change24h: number | null }> = {};
  for (const [id, values] of Object.entries(data)) {
    out[id] = {
      price: values[vsCurrency],
      change24h: values[`${vsCurrency}_24h_change`] ?? null,
    };
  }
  return out;
}

export async function searchCoin(
  query: string
): Promise<{ id: string; symbol: string; name: string; marketCapRank: number | null }[]> {
  const data = await cgFetch<{
    coins: { id: string; symbol: string; name: string; market_cap_rank: number | null }[];
  }>(`/search?query=${encodeURIComponent(query)}`);

  return data.coins.slice(0, 5).map((c) => ({
    id: c.id,
    symbol: c.symbol,
    name: c.name,
    marketCapRank: c.market_cap_rank,
  }));
}

export interface CoinDetail {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  change24h: number | null;
  platforms: Record<string, string>; // chain -> contract address, "" for the chain's own native coin
  detailPlatforms: Record<string, { contract_address: string; decimal_place: number }>;
}

export async function getCoinDetail(id: string): Promise<CoinDetail> {
  const data = await cgFetch<{
    id: string;
    symbol: string;
    name: string;
    platforms: Record<string, string>;
    detail_platforms: Record<string, { contract_address: string; decimal_place: number }>;
    market_data?: {
      current_price?: { usd?: number };
      market_cap?: { usd?: number };
      price_change_percentage_24h?: number;
    };
  }>(`/coins/${encodeURIComponent(id)}?localization=false&tickers=false&community_data=false&developer_data=false`);

  return {
    id: data.id,
    symbol: data.symbol,
    name: data.name,
    priceUsd: data.market_data?.current_price?.usd ?? null,
    marketCapUsd: data.market_data?.market_cap?.usd ?? null,
    change24h: data.market_data?.price_change_percentage_24h ?? null,
    platforms: data.platforms ?? {},
    detailPlatforms: data.detail_platforms ?? {},
  };
}

export async function getTrending(): Promise<
  { id: string; symbol: string; name: string; marketCapRank: number | null }[]
> {
  const data = await cgFetch<{
    coins: { item: { id: string; symbol: string; name: string; market_cap_rank: number | null } }[];
  }>("/search/trending");

  return data.coins.slice(0, 10).map((c) => ({
    id: c.item.id,
    symbol: c.item.symbol,
    name: c.item.name,
    marketCapRank: c.item.market_cap_rank,
  }));
}

export async function getGlobalMarket(): Promise<{
  totalMarketCapUsd: number;
  totalVolumeUsd: number;
  btcDominance: number;
  marketCapChange24h: number;
}> {
  const data = await cgFetch<{
    data: {
      total_market_cap: { usd: number };
      total_volume: { usd: number };
      market_cap_percentage: { btc: number };
      market_cap_change_percentage_24h_usd: number;
    };
  }>("/global");

  return {
    totalMarketCapUsd: data.data.total_market_cap.usd,
    totalVolumeUsd: data.data.total_volume.usd,
    btcDominance: data.data.market_cap_percentage.btc,
    marketCapChange24h: data.data.market_cap_change_percentage_24h_usd,
  };
}
