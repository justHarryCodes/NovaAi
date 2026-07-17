const NETWORK_HOST: Record<"ethereum" | "base", string> = {
  ethereum: "eth-mainnet.g.alchemy.com",
  base: "base-mainnet.g.alchemy.com",
};

/**
 * alchemy-sdk's `.core.*` methods route through a bundled ethers v5
 * JsonRpcProvider that sets `referrer: "client"` on its fetch calls.
 * Node's native fetch (undici) rejects that as an invalid URL, so every
 * `.core.*` call throws "Referrer 'client' is not a valid URL" under
 * Next.js's Node runtime. Calling Alchemy's JSON-RPC endpoint directly
 * sidesteps the broken transport — same real API, no SDK bug in the way.
 */
export async function alchemyRpc<T>(
  network: "ethereum" | "base",
  apiKey: string,
  method: string,
  params: unknown[]
): Promise<T> {
  const url = `https://${NETWORK_HOST[network]}/v2/${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });

  if (!res.ok) {
    throw new Error(`Alchemy ${method} returned HTTP ${res.status}`);
  }

  const json = await res.json();
  if (json.error) {
    throw new Error(`Alchemy ${method} error: ${json.error.message}`);
  }
  return json.result as T;
}
