"use client";

/**
 * Shows a notification directly from client state (e.g. a transaction the
 * browser already watched confirm) via the service worker — no server
 * round-trip needed since there's nothing the server knows that the
 * client doesn't already have.
 */
export async function showLocalNotification(
  title: string,
  body: string,
  url = "/dashboard"
): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (Notification.permission !== "granted") return;

  const registration = await navigator.serviceWorker.ready;
  await registration.showNotification(title, {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url },
  });
}
