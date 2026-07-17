"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import type { SupportedChain, WalletProfileDoc } from "@/lib/firestoreSchema";
import { NATIVE_CURRENCY_SYMBOL } from "@/lib/nativeCurrency";
import { ScoreBarChart } from "./ScoreBarChart";

// Simple, documented activity heuristic based on total resolved tx count.
function activityLevel(totalTxCount: number): string {
  if (totalTxCount === 0) return "Inactive";
  if (totalTxCount < 50) return "Light";
  if (totalTxCount < 500) return "Moderate";
  return "Heavy";
}

function formatWalletAge(timestamp?: number): string {
  if (!timestamp) return "Unknown";
  const years = (Date.now() - timestamp) / (365.25 * 24 * 60 * 60 * 1000);
  if (years < 1) return `${Math.max(1, Math.round(years * 12))} mo`;
  return `${years.toFixed(1)} yr`;
}

// Preferred/primary chain, ranked by real per-chain tx count.
function primaryChain(profile: WalletProfileDoc): SupportedChain | null {
  if (profile.activeChains.length === 0) return null;
  return [...profile.activeChains].sort(
    (a, b) => (profile.chains[b]?.txCount?.value ?? 0) - (profile.chains[a]?.txCount?.value ?? 0)
  )[0];
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

export default function ProfilePage() {
  const { address, isConnected } = useAccount();
  const [profile, setProfile] = useState<WalletProfileDoc | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!address) return;
    setLoading(true);
    fetch(`/api/analyze-wallet?address=${address}`)
      .then((res) => res.json())
      .then((data) => setProfile(data.profile ?? null))
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, [address]);

  if (!isConnected) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
        <p className="text-neutral-300">Connect your wallet to see your intelligence profile.</p>
        <ConnectButton />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-indigo-200">Intelligence Profile</h1>
          <p className="font-mono text-xs text-neutral-500">{address}</p>
        </div>
        <Link href="/dashboard" className="text-xs text-neutral-400 hover:text-indigo-300">
          ← Back to chat
        </Link>
      </header>

      {loading && <p className="text-sm text-neutral-400">Analyzing your wallet…</p>}
      {!loading && !profile && <p className="text-sm text-neutral-400">No profile data yet.</p>}

      {profile && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Wallet age" value={formatWalletAge(profile.oldestWalletAgeTimestamp)} />
            <StatTile label="Activity level" value={activityLevel(profile.totalTxCount)} />
            <StatTile label="Total transactions" value={profile.totalTxCount.toLocaleString()} />
            <StatTile label="Primary chain" value={primaryChain(profile) ?? "—"} />
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
            <h2 className="mb-2 text-sm font-medium text-neutral-300">Interest scores</h2>
            <ScoreBarChart scores={profile.scores} />
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
            <h2 className="mb-3 text-sm font-medium text-neutral-300">Gas spent by chain</h2>
            <div className="flex flex-col gap-2">
              {profile.activeChains.map((chain) => {
                const c = profile.chains[chain];
                const symbol = NATIVE_CURRENCY_SYMBOL[chain];
                return (
                  <div key={chain} className="flex items-center justify-between text-sm">
                    <span className="text-neutral-400">{chain}</span>
                    <span className="text-neutral-100">
                      {c?.gasSpentNative ? `${c.gasSpentNative.value.toFixed(4)} ${symbol}` : "—"}
                      {c?.gasSpentNative && (
                        <span className="ml-2 text-xs text-neutral-500">
                          via {c.gasSpentNative.source}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {profile.aiExplanation && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4">
              <h2 className="mb-2 text-sm font-medium text-indigo-200">Nova&apos;s take</h2>
              <p className="text-sm leading-relaxed text-neutral-200">{profile.aiExplanation}</p>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
