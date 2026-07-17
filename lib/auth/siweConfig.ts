import { createPublicClient, http } from "viem";
import { mainnet } from "viem/chains";
import { configure, createViemConfig } from "@signinwithethereum/siwe";

let configured = false;

/**
 * Configures the SIWE library's signature verifier once per server
 * instance. A mainnet client is enough here — standard EOA signatures
 * (MetaMask, Rainbow, etc.) recover locally via ECDSA and never touch
 * this RPC; it's only consulted for ERC-1271 smart-contract-wallet
 * verification.
 */
export async function ensureSiweConfigured(): Promise<void> {
  if (configured) return;
  const publicClient = createPublicClient({ chain: mainnet, transport: http() });
  configure(await createViemConfig({ publicClient }));
  configured = true;
}
