import { getAdminFirestore } from "./firebaseAdmin";
import type { ConversationDoc } from "./firestoreSchema";
import type { ChatMessage } from "./ai/chatMessage";

function titleFromMessages(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user");
  if (!firstUser) return "New chat";
  return firstUser.content.length > 60 ? `${firstUser.content.slice(0, 60)}…` : firstUser.content;
}

/**
 * Saves a completed chat turn for a signed-in wallet. Updates the given
 * conversation if it exists and is owned by this wallet, otherwise starts
 * a new one — returns the conversation id either way so the client can
 * keep appending to the same thread.
 */
export async function persistConversationTurn(
  walletAddress: string,
  conversationId: string | undefined,
  fullMessages: ChatMessage[]
): Promise<string> {
  const db = getAdminFirestore();
  const now = Date.now();

  if (conversationId) {
    const ref = db.collection("conversations").doc(conversationId);
    const snapshot = await ref.get();
    if (snapshot.exists && (snapshot.data() as ConversationDoc).walletAddress === walletAddress) {
      await ref.update({ messages: fullMessages, updatedAt: now });
      return conversationId;
    }
  }

  const ref = db.collection("conversations").doc();
  const conversation: ConversationDoc = {
    id: ref.id,
    walletAddress,
    title: titleFromMessages(fullMessages),
    messages: fullMessages,
    createdAt: now,
    updatedAt: now,
  };
  await ref.set(conversation);
  return ref.id;
}
