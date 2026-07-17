export async function getFearGreedIndex(): Promise<{
  value: number;
  classification: string;
  updatedAt: string;
}> {
  const res = await fetch("https://api.alternative.me/fng/?limit=1");
  if (!res.ok) {
    throw new Error(`Fear & Greed API returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const entry = data.data[0];

  return {
    value: Number(entry.value),
    classification: entry.value_classification,
    updatedAt: new Date(Number(entry.timestamp) * 1000).toISOString(),
  };
}
