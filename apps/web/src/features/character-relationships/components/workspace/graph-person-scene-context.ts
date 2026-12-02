"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";

import { createContext, use } from "react";

import type { GraphPersonEmphasis } from "../../model/workspace/graph-person-emphasis";
import type { GraphPersonFocusChange } from "../../model/workspace/graph-person-hover";
import type { GraphPersonLabels } from "../../model/workspace/graph-person-labels";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { PersonPredecessors } from "../../model/workspace/graph-person-skeleton";
import type { GraphPairStroke } from "../../model/workspace/graph-person-strokes";
import type { GraphPersonCover } from "./use-graph-person-camera";

export type GraphPersonCameraCarry = {
  onChange: (viewport: CharacterGraphViewport) => void;
  readCarried: () => Nullable<CharacterGraphViewport>;
};

export type GraphPersonCanvasScene = GraphPersonSceneBase & {
  lineIds: ReadonlySet<string>;
  predecessorById: PersonPredecessors;
};

export type GraphPersonMiniMapState = {
  isOpen: boolean;
  onToggle: () => void;
};

export type GraphPersonSceneValue = GraphPersonSceneBase & {
  emphasis: Nullable<GraphPersonEmphasis>;
  labelPairIds: ReadonlySet<string>;
  labels: GraphPersonLabels;
  onFocusChange: (change: GraphPersonFocusChange) => void;
};

type GraphPersonSceneBase = {
  camera: GraphPersonCameraCarry;
  cover: GraphPersonCover;
  miniMap: Nullable<GraphPersonMiniMapState>;
  onResetMap: Nullable<() => void>;
  onResetView: () => void;
  rootId: string;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
  strokes: ReadonlyMap<string, GraphPairStroke>;
};

export const GraphPersonSceneContext = createContext<Nullable<GraphPersonSceneValue>>(null);

export function useGraphPersonScene(): GraphPersonSceneValue {
  const value = use(GraphPersonSceneContext);
  if (value === null) throw new Error("GraphPersonSceneContext is not provided");
  return value;
}
