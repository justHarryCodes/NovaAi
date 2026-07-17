const BASE_URL = "https://api.llama.fi";

async function llamaFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`DefiLlama ${path} returned HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function getProtocolTVL(slug: string): Promise<number> {
  return llamaFetch<number>(`/tvl/${encodeURIComponent(slug)}`);
}

export async function getProtocolDetail(slug: string): Promise<{
  name: string;
  tvl: number;
  chainTvls: Record<string, number>;
  chains: string[];
  category: string | null;
}> {
  const data = await llamaFetch<{
    name: string;
    tvl: { date: number; totalLiquidityUSD: number }[];
    currentChainTvls?: Record<string, number>;
    category?: string;
  }>(`/protocol/${encodeURIComponent(slug)}`);

  const chainTvls = data.currentChainTvls ?? {};

  return {
    name: data.name,
    tvl: data.tvl?.at(-1)?.totalLiquidityUSD ?? 0,
    chainTvls,
    // Parent-protocol entries return an empty `chains` array; derive it
    // from the real per-chain TVL breakdown instead.
    chains: Object.keys(chainTvls),
    category: data.category ?? null,
  };
}

export async function getTopChainsByTVL(
  limit = 10
): Promise<{ name: string; tvl: number; tokenSymbol: string | null }[]> {
  const data = await llamaFetch<
    { name: string; tvl: number; tokenSymbol: string | null }[]
  >("/v2/chains");

  return data
    .filter((c) => c.tvl > 0)
    .sort((a, b) => b.tvl - a.tvl)
    .slice(0, limit)
    .map((c) => ({ name: c.name, tvl: c.tvl, tokenSymbol: c.tokenSymbol }));
}
