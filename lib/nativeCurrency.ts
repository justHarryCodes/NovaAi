import type { SupportedChain } from "./firestoreSchema";

// Ground truth so nothing in the app has to guess/hallucinate a chain's gas
// token — X Layer's native currency is OKB (not "XLA" or any other invented symbol).
export const NATIVE_CURRENCY_SYMBOL: Record<SupportedChain, string> = {
  ethereum: "ETH",
  base: "ETH",
  xlayer: "OKB",
};
