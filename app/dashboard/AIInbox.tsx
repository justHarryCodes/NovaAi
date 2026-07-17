"use client";

import { useEffect, useRef, useState } from "react";
import type { RecommendationDoc } from "@/lib/firestoreSchema";

const CATEGORY_COLOR: Record<string, string> = {
  ai: "text-sky-300 border-sky-500/30 bg-sky-500/10",
  gaming: "text-amber-300 border-amber-500/30 bg-amber-500/10",
  defi: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
  nft: "text-fuchsia-300 border-fuchsia-500/30 bg-fuchsia-500/10",
};

function track(walletAddress: string, campaignId: string, action: "viewed" | "clicked") {
  fetch("/api/recommendations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ walletAddress, campaignId, action }),
  }).catch(() => {});
}

function RecommendationCard({
  address,
  rec,
}: {
  address: string;
  rec: RecommendationDoc;
}) {
  const [expanded, setExpanded] = useState(false);
  const viewedRef = useRef(false);

  useEffect(() => {
    if (!viewedRef.current) {
      viewedRef.current = true;
      track(address, rec.campaignId, "viewed");
    }
  }, [address, rec.campaignId]);

  return (
    <div className="w-64 shrink-0 rounded-xl border border-neutral-800 bg-neutral-900/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${CATEGORY_COLOR[rec.category] ?? "text-neutral-300 border-neutral-700 bg-neutral-800"}`}>
          {rec.category}
        </span>
        <span className="text-xs font-semibold text-indigo-300">{rec.matchScore}% match</span>
      </div>
      <p className="mt-2 text-sm font-medium text-neutral-100">{rec.appName}</p>
      <p className="text-xs text-neutral-500">{rec.chain}</p>
      <p className={`mt-2 text-xs text-neutral-400 ${expanded ? "" : "line-clamp-2"}`}>
        {rec.explanation}
      </p>
      <button
        onClick={() => {
          if (!expanded) track(address, rec.campaignId, "clicked");
          setExpanded((v) => !v);
        }}
        className="mt-2 text-xs font-medium text-indigo-300 hover:text-indigo-200"
      >
        {expanded ? "Show less" : "Why this matches you →"}
      </button>
    </div>
  );
}

export function AIInbox({ address }: { address: string }) {
  const [recommendations, setRecommendations] = useState<RecommendationDoc[] | null>(null);

  useEffect(() => {
    fetch(`/api/recommendations?address=${address}`)
      .then((res) => res.json())
      .then((data) => setRecommendations(data.recommendations ?? []))
      .catch(() => setRecommendations([]));
  }, [address]);

  if (!recommendations || recommendations.length === 0) return null;

  return (
    <div className="shrink-0 border-b border-neutral-800 px-4 py-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">
        AI Inbox — recommended for you
      </p>
      <div className="flex gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {recommendations.slice(0, 4).map((rec) => (
          <RecommendationCard key={rec.campaignId} address={address} rec={rec} />
        ))}
      </div>
    </div>
  );
}
