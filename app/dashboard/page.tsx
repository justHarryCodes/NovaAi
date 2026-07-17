"use client";

import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import type { ChatMessage } from "@/lib/ai/chatMessage";
import type { WalletProfileDoc } from "@/lib/firestoreSchema";
import { AIInbox } from "./AIInbox";
import { Sidebar } from "./Sidebar";
import { SwapProposalCard } from "./SwapProposalCard";
import { NovaLogo } from "@/app/components/NovaLogo";

const QUICK_ACTIONS = [
  "Analyze my wallet",
  "Analyze my portfolio",
  "Analyze my NFT collection",
  "Analyze my DeFi activity",
  "Swap tokens",
  "Find AI applications",
  "Discover GameFi projects",
  "Find earning opportunities",
  "Explore new ecosystems",
  "Discover trending apps",
];

function NovaAvatar() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 text-xs font-semibold text-white">
      N
    </div>
  );
}

function UserAvatar({ address }: { address?: string }) {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-700 text-[10px] font-medium text-neutral-200">
      {address ? address.slice(2, 4).toUpperCase() : "Y"}
    </div>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
      <path d="M3 5.5A.75.75 0 0 1 3.75 4.75h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 5.5Zm0 4.5a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 10Zm0 4.5a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75Z" />
    </svg>
  );
}

export default function Dashboard() {
  const { address, isConnected } = useAccount();
  const [profile, setProfile] = useState<WalletProfileDoc | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!address) return;
    setAnalyzing(true);
    fetch(`/api/analyze-wallet?address=${address}`)
      .then((res) => res.json())
      .then((data) => setProfile(data.profile ?? null))
      .catch(() => setProfile(null))
      .finally(() => setAnalyzing(false));
  }, [address]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(text: string) {
    if (!text.trim() || sending) return;
    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages,
          walletAddress: address,
          conversationId,
          // Lets the server decide whether to also push a notification —
          // if the tab was already hidden when this was sent, the user
          // won't see the reply land live.
          backgrounded: document.visibilityState === "hidden",
        }),
      });
      const data = await res.json();
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content: data.reply,
          ...(data.swapProposal ? { swapProposal: data.swapProposal } : {}),
        },
      ]);
      if (data.conversationId) setConversationId(data.conversationId);
    } catch {
      setMessages([
        ...nextMessages,
        { role: "assistant", content: "Something went wrong reaching Nova. Try again?" },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleNewChat() {
    setMessages([]);
    setConversationId(undefined);
  }

  function handleSelectConversation(id: string, savedMessages: ChatMessage[]) {
    setMessages(savedMessages);
    setConversationId(id);
  }

  if (!isConnected) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
        <p className="text-neutral-300">Connect your wallet to talk to Nova.</p>
        <ConnectButton />
      </main>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        address={address}
        currentConversationId={conversationId}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top nav — logo lives here (not duplicated in the always-visible
            desktop sidebar); hamburger only shows on mobile, where the
            sidebar is a drawer instead. */}
        <header className="flex shrink-0 items-center gap-3 border-b border-neutral-800 bg-neutral-950/80 px-4 py-3 backdrop-blur">
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
            className="text-neutral-400 hover:text-neutral-200 md:hidden"
          >
            <MenuIcon />
          </button>
          <div className="hidden md:block">
            <NovaLogo />
          </div>
          <p className="truncate text-xs text-neutral-400">
            {analyzing
              ? "Analyzing your wallet…"
              : profile
              ? `Active on ${profile.activeChains.join(", ") || "no chains yet"}`
              : "Waiting for wallet analysis"}
          </p>
        </header>

        {address && <AIInbox address={address} />}

        {/* Quick actions — horizontal scroll strip, never wraps */}
        <div className="shrink-0 border-b border-neutral-800 px-4 py-2">
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action}
                onClick={() => sendMessage(action)}
                disabled={sending}
                className="shrink-0 whitespace-nowrap rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200 transition-colors hover:bg-indigo-500/20 disabled:opacity-40"
              >
                {action}
              </button>
            ))}
          </div>
        </div>

        {/* Message list — the only scrollable region */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
          <div className="mx-auto flex max-w-2xl flex-col gap-4">
            {messages.length === 0 && (
              <p className="mt-8 text-center text-sm text-neutral-500">
                Ask Nova anything about your wallet, or tap a quick action above.
              </p>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex items-end justify-end gap-2">
                  <div className="max-w-[75%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-white shadow-sm">
                    {m.content}
                  </div>
                  <UserAvatar address={address} />
                </div>
              ) : (
                <div key={i} className="flex flex-col gap-2">
                  <div className="flex items-end gap-2">
                    <NovaAvatar />
                    <div className="max-w-[75%] rounded-2xl rounded-bl-sm bg-neutral-800 px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-neutral-100 shadow-sm">
                      {m.content}
                    </div>
                  </div>
                  {m.swapProposal && (
                    <div className="ml-9">
                      <SwapProposalCard proposal={m.swapProposal} />
                    </div>
                  )}
                </div>
              )
            )}
            {sending && (
              <div className="flex items-end gap-2">
                <NovaAvatar />
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-neutral-800 px-4 py-3">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="shrink-0 border-t border-neutral-800 bg-neutral-950 px-4 py-3"
        >
          <div className="mx-auto flex max-w-2xl gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message Nova…"
              className="flex-1 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm text-neutral-100 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition-colors hover:bg-indigo-500 disabled:opacity-40"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                <path d="M2.94 2.94a1.5 1.5 0 0 1 1.61-.34l12.5 5a1.5 1.5 0 0 1 0 2.8l-12.5 5a1.5 1.5 0 0 1-2.07-1.79L3.9 10 2.48 4.73a1.5 1.5 0 0 1 .46-1.79Z" />
              </svg>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
