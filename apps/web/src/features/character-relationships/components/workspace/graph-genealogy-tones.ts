export const GRAPH_GENEALOGY_HOUSE_TONES = [
  {
    dot: "bg-graph-tone-1",
    fill: "bg-graph-tone-1/20",
    miniMap: "var(--graph-tone-1)",
    stripe: "bg-graph-tone-1",
  },
  {
    dot: "bg-graph-tone-4",
    fill: "bg-graph-tone-4/20",
    miniMap: "var(--graph-tone-4)",
    stripe: "bg-graph-tone-4",
  },
  {
    dot: "bg-graph-tone-3",
    fill: "bg-graph-tone-3/20",
    miniMap: "var(--graph-tone-3)",
    stripe: "bg-graph-tone-3",
  },
  {
    dot: "bg-graph-tone-2",
    fill: "bg-graph-tone-2/20",
    miniMap: "var(--graph-tone-2)",
    stripe: "bg-graph-tone-2",
  },
  {
    dot: "bg-graph-tone-5",
    fill: "bg-graph-tone-5/20",
    miniMap: "var(--graph-tone-5)",
    stripe: "bg-graph-tone-5",
  },
] as const;

export function toGraphGenealogyHouseTone(index: number) {
  const tones = GRAPH_GENEALOGY_HOUSE_TONES;
  return tones[index % tones.length] ?? tones[0];
}
