"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InterestScores } from "@/lib/firestoreSchema";

// Validated dark-mode categorical palette (see dataviz skill's
// scripts/validate_palette.js) — this exact order (blue, green, magenta,
// yellow) is required for CVD-safe adjacency; don't reorder the bars
// without re-validating.
const CATEGORY_SPEC = [
  { key: "ai", label: "AI", color: "#3987e5" },
  { key: "defi", label: "DeFi", color: "#008300" },
  { key: "nft", label: "NFT", color: "#d55181" },
  { key: "gaming", label: "Gaming", color: "#c98500" },
] as const;

const MUTED = "#898781";
const GRIDLINE = "#2c2c2a";
const TEXT_SECONDARY = "#c3c2b7";

export function ScoreBarChart({ scores }: { scores: InterestScores }) {
  const data = CATEGORY_SPEC.map((c) => ({
    name: scores.partial[c.key] ? `${c.label} *` : c.label,
    value: scores[c.key],
    color: c.color,
  }));

  const hasPartial = CATEGORY_SPEC.some((c) => scores.partial[c.key]);

  return (
    <div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 20, right: 8, left: 8, bottom: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={GRIDLINE} />
          <XAxis
            dataKey="name"
            axisLine={{ stroke: GRIDLINE }}
            tickLine={false}
            tick={{ fill: MUTED, fontSize: 12 }}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            axisLine={false}
            tickLine={false}
            tick={{ fill: MUTED, fontSize: 11 }}
            width={28}
          />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            contentStyle={{
              background: "#1a1a19",
              border: "1px solid rgba(255,255,255,0.10)",
              borderRadius: 8,
              fontSize: 12,
            }}
            labelStyle={{ color: TEXT_SECONDARY }}
            itemStyle={{ color: "#ffffff" }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={24}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
            <LabelList dataKey="value" position="top" fill={TEXT_SECONDARY} fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {hasPartial && (
        <p className="mt-1 text-xs text-neutral-500">
          * partial data — treat as a rough signal, not a confident read
        </p>
      )}
    </div>
  );
}
