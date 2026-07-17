"use client";

import { useNotifications } from "@/lib/useNotifications";

export function NotificationToggle({ address }: { address?: string }) {
  const { status, enable, disable } = useNotifications(address);

  if (status === "unsupported" || status === "checking") return null;

  if (status === "denied") {
    return (
      <p className="px-2 text-xs text-neutral-600">
        Notifications blocked — enable them in your browser&apos;s site settings.
      </p>
    );
  }

  const enabled = status === "enabled";

  return (
    <button
      onClick={() => (enabled ? disable() : enable())}
      disabled={!address}
      className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-xs text-neutral-400 hover:bg-neutral-900 hover:text-indigo-300 disabled:opacity-40"
    >
      <span>Push notifications</span>
      <span
        className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${
          enabled ? "bg-indigo-600" : "bg-neutral-700"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
            enabled ? "translate-x-3.5" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}
