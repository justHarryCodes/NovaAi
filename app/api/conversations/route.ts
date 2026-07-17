import { NextRequest, NextResponse } from "next/server";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import { getSessionAddress } from "@/lib/auth/getSessionAddress";
import type { ConversationDoc } from "@/lib/firestoreSchema";

export async function GET(req: NextRequest) {
  const sessionAddress = getSessionAddress(req);
  if (!sessionAddress) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const db = getAdminFirestore();
  const snapshot = await db
    .collection("conversations")
    .where("walletAddress", "==", sessionAddress)
    .get();

  const conversations = snapshot.docs
    .map((d) => d.data() as ConversationDoc)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(({ id, title, updatedAt, createdAt }) => ({ id, title, updatedAt, createdAt }));

  return NextResponse.json({ conversations });
}

export async function POST(req: NextRequest) {
  const sessionAddress = getSessionAddress(req);
  if (!sessionAddress) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const db = getAdminFirestore();
  const ref = db.collection("conversations").doc();
  const now = Date.now();
  const conversation: ConversationDoc = {
    id: ref.id,
    walletAddress: sessionAddress,
    title: "New chat",
    messages: [],
    createdAt: now,
    updatedAt: now,
  };

  await ref.set(conversation);
  return NextResponse.json({ conversation });
}
