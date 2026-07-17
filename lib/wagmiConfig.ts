import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { base, mainnet, xLayer } from "wagmi/chains";

export const wagmiConfig = getDefaultConfig({
  appName: "Nova",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "",
  chains: [xLayer, mainnet, base],
  ssr: true,
});
