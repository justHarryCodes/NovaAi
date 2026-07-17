import type { SwapProposal } from "./tools";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  swapProposal?: SwapProposal;
}
