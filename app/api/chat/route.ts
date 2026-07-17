import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import type { CampaignDoc, WalletProfileDoc } from "@/lib/firestoreSchema";
import { buildNovaSystemPrompt } from "@/lib/ai/novaSystemPrompt";
import { callGroqWithTools } from "@/lib/ai/groq";
import { callGemini } from "@/lib/ai/gemini";
import { getMatchingCampaigns } from "@/lib/recommendations";
import { getSessionAddress } from "@/lib/auth/getSessionAddress";
import { persistConversationTurn } from "@/lib/conversations";
import { sendPushToWallet } from "@/lib/push/sendPush";
import type { ChatMessage } from "@/lib/ai/chatMessage";
import type { SwapProposal } from "@/lib/ai/tools";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const messages = body?.messages as ChatMessage[] | undefined;
  const walletAddress = body?.walletAddress as string | undefined;
  const conversationId =
    typeof body?.conversationId === "string" ? body.conversationId : undefined;
  const backgrounded = body?.backgrounded === true;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "messages is required" }, { status: 400 });
  }
  if (walletAddress && !isAddress(walletAddress)) {
    return NextResponse.json({ error: "Invalid walletAddress" }, { status: 400 });
  }

  let profile: WalletProfileDoc | null = null;
  let matchingCampaigns: CampaignDoc[] = [];
  if (walletAddress) {
    const db = getAdminFirestore();
    const snapshot = await db
      .collection("walletProfiles")
      .doc(walletAddress.toLowerCase())
      .get();
    if (snapshot.exists) {
      profile = snapshot.data() as WalletProfileDoc;
      matchingCampaigns = await getMatchingCampaigns(profile);
    }
  }

  const systemPrompt = buildNovaSystemPrompt(profile, matchingCampaigns);

  // Chat history is only ever saved for wallets that signed in via SIWE,
  // and only into a conversation actually owned by that same wallet.
  const sessionAddress = getSessionAddress(req);
  const canPersist =
    !!sessionAddress && !!walletAddress && sessionAddress === walletAddress.toLowerCase();

  async function maybePersist(
    reply: string,
    swapProposal?: SwapProposal
  ): Promise<string | undefined> {
    if (!canPersist) return undefined;
    const fullThread: ChatMessage[] = [
      ...messages!,
      { role: "assistant", content: reply, ...(swapProposal ? { swapProposal } : {}) },
    ];
    try {
      return await persistConversationTurn(sessionAddress!, conversationId, fullThread);
    } catch (err) {
      console.error("persistConversationTurn failed", err);
      return undefined;
    }
  }

  async function maybeNotify(reply: string): Promise<void> {
    if (!backgrounded || !walletAddress) return;
    const snippet = reply.length > 120 ? `${reply.slice(0, 120)}…` : reply;
    await sendPushToWallet(walletAddress, {
      title: "Nova replied",
      body: snippet,
      url: "/dashboard",
    }).catch((err) => console.warn("push notification failed for chat reply", err));
  }

  try {
    const { text, swapProposal } = await callGroqWithTools(systemPrompt, messages, {
      walletAddress,
    });
    const [savedConversationId] = await Promise.all([
      maybePersist(text, swapProposal),
      maybeNotify(text),
    ]);
    return NextResponse.json({
      reply: text,
      model: "groq",
      conversationId: savedConversationId,
      swapProposal,
    });
  } catch (groqErr) {
    console.warn("Groq call failed, falling back to Gemini", groqErr);
    try {
      // Gemini fallback path doesn't have tool-calling wired up — it still
      // answers from the wallet profile/campaign context, just without
      // live market tools or swap quotes.
      const reply = await callGemini(systemPrompt, messages);
      const [savedConversationId] = await Promise.all([maybePersist(reply), maybeNotify(reply)]);
      return NextResponse.json({ reply, model: "gemini", conversationId: savedConversationId });
    } catch (geminiErr) {
      console.error("Gemini fallback also failed", geminiErr);
      return NextResponse.json(
        {
          reply:
            "Nova's AI backends are unreachable right now — please try again in a moment.",
          model: "none",
          error: true,
        },
        { status: 200 }
      );
    }
  }
}
