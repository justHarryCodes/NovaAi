import { NextRequest, NextResponse } from "next/server";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import { getSessionAddress } from "@/lib/auth/getSessionAddress";
import type { ConversationDoc } from "@/lib/firestoreSchema";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const sessionAddress = getSessionAddress(req);
  if (!sessionAddress) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await params;
  const db = getAdminFirestore();
  const snapshot = await db.collection("conversations").doc(id).get();

  if (!snapshot.exists) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const conversation = snapshot.data() as ConversationDoc;
  if (conversation.walletAddress !== sessionAddress) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ conversation });
}
