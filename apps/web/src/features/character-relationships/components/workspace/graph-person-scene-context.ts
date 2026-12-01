"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";

import { createContext, use } from "react";

import type {
  GraphPersonEmphasis,
  GraphPersonFocus,
} from "../../model/workspace/graph-person-emphasis";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { GraphPairStroke } from "../../model/workspace/graph-person-strokes";
import type { GraphPersonCover } from "./use-graph-person-camera";

export type GraphPersonCameraCarry = {
  onChange: (viewport: CharacterGraphViewport) => void;
  readCarried: () => Nullable<CharacterGraphViewport>;
};

export type GraphPersonCanvasScene = {
  camera: GraphPersonCameraCarry;
  cover: GraphPersonCover;
  labelPairIds: ReadonlySet<string>;
  miniMap: Nullable<GraphPersonMiniMapState>;
  onResetMap: Nullable<() => void>;
  rootId: string;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
  strokes: ReadonlyMap<string, GraphPairStroke[]>;
};

export type GraphPersonMiniMapState = {
  isOpen: boolean;
  onToggle: () => void;
};

export type GraphPersonSceneValue = GraphPersonCanvasScene & {
  emphasis: Nullable<GraphPersonEmphasis>;
  onFocusChange: (focus: GraphPersonFocus) => void;
};

export const GraphPersonSceneContext = createContext<Nullable<GraphPersonSceneValue>>(null);

export function useGraphPersonScene(): GraphPersonSceneValue {
  const value = use(GraphPersonSceneContext);
  if (value === null) throw new Error("GraphPersonSceneContext is not provided");
  return value;
}
