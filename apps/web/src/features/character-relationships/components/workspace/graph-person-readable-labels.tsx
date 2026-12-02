"use client";

import { useStore, ViewportPortal } from "@xyflow/react";

import { cn } from "@/lib/utils";

import { toGraphPersonDetailLevel } from "../../model/workspace/graph-person-camera";
import {
  toGraphPersonLabelScale,
  toGraphPersonLabelZoom,
} from "../../model/workspace/graph-person-labels";
import { GraphPersonNamePlate } from "./graph-person-name-plate";
import { useGraphPersonScene } from "./graph-person-scene-context";
import { useGraphScene } from "./graph-scene-context";

const READABLE_LABELS = {
  label:
    "absolute flex w-max -translate-x-1/2 items-center justify-center text-center leading-tight text-foreground",
  side: { above: "-translate-y-full origin-bottom", below: "origin-top" },
} as const;

export function GraphPersonReadableLabels() {
  const { characters } = useGraphScene();
  const { labels } = useGraphPersonScene();
  const zoom = useStore((state) => state.transform[2]);
  const level = toGraphPersonDetailLevel(zoom);
  const scale = toGraphPersonLabelScale(zoom);
  const readable = [...labels({ level, zoom: toGraphPersonLabelZoom(zoom) })].flatMap(
    ([id, placement]) => {
      const character = characters.get(id);
      return placement.kind === "readable" && character !== undefined
        ? [{ character, id, placement }]
        : [];
    },
  );
  if (readable.length === 0) return null;

  return (
    <ViewportPortal>
      <div aria-hidden className="pointer-events-none">
        {readable.map(({ character, id, placement }) => (
          <span
            className={cn(READABLE_LABELS.label, READABLE_LABELS.side[placement.side])}
            data-readable-label={id}
            key={id}
            style={{ left: placement.anchor.x, scale, top: placement.anchor.y }}
          >
            <GraphPersonNamePlate
              isRoot={character.isRoot}
              lines={character.isRoot || level === "detail" ? 2 : 1}
              name={character.node.displayName}
            />
          </span>
        ))}
      </div>
    </ViewportPortal>
  );
}
