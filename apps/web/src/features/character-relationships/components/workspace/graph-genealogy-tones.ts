export const GRAPH_GENEALOGY_HOUSE_TONES = [
  { dot: "bg-chart-1", fill: "bg-chart-1/20", miniMap: "var(--chart-1)", stripe: "bg-chart-1" },
  { dot: "bg-chart-4", fill: "bg-chart-4/20", miniMap: "var(--chart-4)", stripe: "bg-chart-4" },
  { dot: "bg-chart-3", fill: "bg-chart-3/20", miniMap: "var(--chart-3)", stripe: "bg-chart-3" },
  { dot: "bg-chart-2", fill: "bg-chart-2/20", miniMap: "var(--chart-2)", stripe: "bg-chart-2" },
  { dot: "bg-chart-5", fill: "bg-chart-5/20", miniMap: "var(--chart-5)", stripe: "bg-chart-5" },
] as const;

export function toGraphGenealogyHouseTone(index: number) {
  const tones = GRAPH_GENEALOGY_HOUSE_TONES;
  return tones[index % tones.length] ?? tones[0];
}
