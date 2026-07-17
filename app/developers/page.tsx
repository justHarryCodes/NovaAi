"use client";

import { useState, type FormEvent } from "react";
import type { CampaignDoc, InterestCategory, SupportedChain } from "@/lib/firestoreSchema";

const CHAINS: SupportedChain[] = ["ethereum", "base", "xlayer"];
const CATEGORIES: InterestCategory[] = ["ai", "gaming", "defi", "nft"];

export default function DevelopersPage() {
  const [appName, setAppName] = useState("");
  const [chain, setChain] = useState<SupportedChain>("xlayer");
  const [category, setCategory] = useState<InterestCategory>("defi");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [budget, setBudget] = useState("");
  const [goal, setGoal] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CampaignDoc | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appName,
          chain,
          category,
          description,
          targetAudienceTags: tags.split(",").map((t) => t.trim()).filter(Boolean),
          budget: Number(budget),
          goal,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setResult(data.campaign);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <main className="flex flex-1 flex-col items-center px-6 py-16">
        <div className="w-full max-w-lg rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-8">
          <h1 className="text-xl font-semibold text-indigo-200">
            {result.appName} is live on Nova
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Matched against real analyzed wallet profiles in Nova&apos;s database.
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <dt className="text-xs text-neutral-500">Potential reach</dt>
              <dd className="text-2xl font-semibold text-white">
                {result.reachEstimate.toLocaleString()}
              </dd>
              <dd className="text-xs text-neutral-500">wallets scoring 50+ in {result.category}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Est. engagement rate</dt>
              <dd className="text-2xl font-semibold text-white">
                {(result.engagementRateEstimate * 100).toFixed(1)}%
              </dd>
              <dd className="text-xs text-neutral-500">
                {result.engagementIsDefault
                  ? "documented default — not enough tracked data yet"
                  : "from real tracked recommendation clicks"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Est. cost per reached wallet</dt>
              <dd className="text-2xl font-semibold text-white">
                ${result.costPerReachedWalletEstimate.toFixed(2)}
              </dd>
              <dd className="text-xs text-neutral-500">budget ÷ reach</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Status</dt>
              <dd className="text-2xl font-semibold text-emerald-400">Active</dd>
              <dd className="text-xs text-neutral-500">now matchable in Nova&apos;s AI Inbox</dd>
            </div>
          </dl>

          <button
            onClick={() => setResult(null)}
            className="mt-8 w-full rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Submit another campaign
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-16">
      <div className="w-full max-w-lg">
        <h1 className="text-2xl font-semibold text-indigo-200">Developer Portal</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Submit your app to reach wallets whose real onchain behavior matches your audience.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm text-neutral-300">
            App name
            <input
              required
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1 text-sm text-neutral-300">
              Chain
              <select
                value={chain}
                onChange={(e) => setChain(e.target.value as SupportedChain)}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
              >
                {CHAINS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm text-neutral-300">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InterestCategory)}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm text-neutral-300">
            Description
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm text-neutral-300">
            Target audience tags (comma-separated)
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="degen, nft-collector, yield-farmer"
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1 text-sm text-neutral-300">
              Campaign budget (USD)
              <input
                required
                type="number"
                min="1"
                step="1"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm text-neutral-300">
              Campaign goal
              <input
                required
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Drive new wallet connections"
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            {submitting ? "Submitting…" : "Submit campaign"}
          </button>
        </form>
      </div>
    </main>
  );
}
