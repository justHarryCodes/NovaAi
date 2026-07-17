"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import type { ChatMessage } from "@/lib/ai/chatMessage";
import { useSiweAuth } from "@/lib/auth/useSiweAuth";
import { useInstallPrompt } from "@/lib/useInstallPrompt";
import { NovaLogo } from "@/app/components/NovaLogo";
import { NotificationToggle } from "./NotificationToggle";

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path d="M10 3a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H4a1 1 0 1 1 0-2h5V4a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export function Sidebar({
  address,
  currentConversationId,
  onNewChat,
  onSelectConversation,
  open,
  onClose,
}: {
  address?: string;
  currentConversationId?: string;
  onNewChat: () => void;
  onSelectConversation: (id: string, messages: ChatMessage[]) => void;
  open: boolean;
  onClose: () => void;
}) {
  const auth = useSiweAuth();
  const { canInstall, promptInstall } = useInstallPrompt();
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.isAuthenticated) {
      setConversations(null);
      return;
    }
    fetch("/api/conversations")
      .then((res) => res.json())
      .then((data) => setConversations(data.conversations ?? []))
      .catch(() => setConversations([]));
  }, [auth.isAuthenticated, currentConversationId]);

  async function handleSelect(id: string) {
    setLoadingId(id);
    try {
      const res = await fetch(`/api/conversations/${id}`);
      const data = await res.json();
      if (res.ok) {
        onSelectConversation(id, data.conversation.messages);
        onClose();
      }
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-72 shrink-0 flex-col bg-neutral-950 transition-transform duration-200 md:static md:translate-x-0 md:border-r md:border-neutral-800 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Branding lives in the main top nav on desktop; the drawer still
            needs its own header (logo + close) when open on mobile. */}
        <div className="flex items-center justify-between px-4 py-4 md:hidden">
          <NovaLogo />
          <button
            onClick={onClose}
            aria-label="Close sidebar"
            className="text-neutral-400 hover:text-neutral-200"
          >
            ✕
          </button>
        </div>
        <div className="hidden h-4 md:block" />

        <div className="px-3">
          <button
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center gap-2 rounded-lg border border-neutral-700 px-3 py-2 text-sm text-neutral-200 hover:bg-neutral-800"
          >
            <PlusIcon />
            New chat
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto px-3">
          {!auth.loading && !auth.isAuthenticated && (
            <button
              onClick={() => auth.signIn()}
              disabled={auth.signingIn}
              className="w-full rounded-lg px-2 py-2 text-left text-xs text-neutral-500 hover:bg-neutral-900 hover:text-indigo-300 disabled:opacity-40"
              title="Sign a message with your wallet — optional, the app works fine without it."
            >
              {auth.signingIn ? "Signing…" : "Sign in to save & view chat history"}
            </button>
          )}

          {auth.isAuthenticated && (
            <>
              <p className="px-2 text-xs font-medium uppercase tracking-wide text-neutral-500">
                History
              </p>
              <div className="mt-1 flex flex-col gap-0.5">
                {conversations === null && (
                  <p className="px-2 py-2 text-xs text-neutral-600">Loading…</p>
                )}
                {conversations?.length === 0 && (
                  <p className="px-2 py-2 text-xs text-neutral-600">No saved chats yet.</p>
                )}
                {conversations?.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => handleSelect(c.id)}
                    disabled={loadingId === c.id}
                    className={`truncate rounded-lg px-2 py-2 text-left text-sm hover:bg-neutral-800 disabled:opacity-50 ${
                      c.id === currentConversationId
                        ? "bg-neutral-800 text-indigo-200"
                        : "text-neutral-300"
                    }`}
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="border-t border-neutral-800 px-3 py-3">
          <NotificationToggle address={address} />
          {canInstall && (
            <button
              onClick={promptInstall}
              className="mt-1 flex w-full items-center justify-between rounded-lg px-2 py-2 text-xs text-neutral-400 hover:bg-neutral-900 hover:text-indigo-300"
            >
              Install Nova app
            </button>
          )}

          <div className="mb-2 mt-2 flex items-center gap-3">
            <Link href="/profile" className="text-xs text-neutral-400 hover:text-indigo-300">
              Profile
            </Link>
            <Link href="/developers" className="text-xs text-neutral-400 hover:text-indigo-300">
              Developers
            </Link>
            {auth.isAuthenticated && (
              <button
                onClick={() => auth.signOut()}
                className="text-xs text-neutral-400 hover:text-indigo-300"
              >
                Sign out
              </button>
            )}
          </div>
          <ConnectButton showBalance={false} chainStatus="icon" accountStatus="address" />
        </div>
      </aside>
    </>
  );
}
