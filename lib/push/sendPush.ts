import webpush from "web-push";
import { getAdminFirestore } from "@/lib/firebaseAdmin";
import type { PushSubscriptionsDoc } from "@/lib/firestoreSchema";

let configured = false;

function ensureConfigured(): void {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    throw new Error("VAPID keys are not configured");
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

/**
 * Sends a push notification to every device a wallet has subscribed on.
 * Subscriptions the push service reports as gone (404/410 — the user
 * uninstalled, cleared data, or the subscription expired) are pruned from
 * Firestore rather than retried forever.
 */
export async function sendPushToWallet(walletAddress: string, payload: PushPayload): Promise<void> {
  ensureConfigured();

  const db = getAdminFirestore();
  const ref = db.collection("pushSubscriptions").doc(walletAddress.toLowerCase());
  const snapshot = await ref.get();
  if (!snapshot.exists) return;

  const doc = snapshot.data() as PushSubscriptionsDoc;
  if (!doc.subscriptions || doc.subscriptions.length === 0) return;

  const stillValid: PushSubscriptionsDoc["subscriptions"] = [];

  await Promise.all(
    doc.subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(payload)
        );
        stillValid.push(sub);
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // subscription is dead — drop it
          return;
        }
        console.warn("push send failed (keeping subscription)", err);
        stillValid.push(sub);
      }
    })
  );

  if (stillValid.length !== doc.subscriptions.length) {
    await ref.set({ walletAddress: doc.walletAddress, subscriptions: stillValid });
  }
}
