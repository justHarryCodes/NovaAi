"use client";

import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";

export default function Home() {
  const { isConnected, address } = useAccount();

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 py-24 text-center bg-gradient-to-b from-neutral-950 via-neutral-950 to-indigo-950/30">
      <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1 text-sm text-indigo-300">
        Built for XLayer
      </span>

      <h1 className="text-5xl sm:text-6xl font-bold tracking-tight bg-gradient-to-r from-indigo-300 via-white to-indigo-300 bg-clip-text text-transparent">
        Nova
      </h1>

      <p className="mt-6 max-w-xl text-lg text-neutral-300">
        Nova is an AI companion for your wallet — it reads your onchain
        behavior and connects you with the Web3 apps, games, and
        opportunities most likely to actually matter to you.
      </p>

      <div className="mt-10">
        <ConnectButton />
      </div>

      {isConnected && address && (
        <div className="mt-6 flex flex-col items-center gap-4">
          <p className="text-sm text-neutral-400">
            Connected as{" "}
            <span className="font-mono text-indigo-300">{address}</span>
          </p>
          <Link
            href="/dashboard"
            className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Talk to Nova →
          </Link>
        </div>
      )}
    </main>
  );
}
