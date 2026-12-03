"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";

import { createContext, use } from "react";

import type {
  GraphPersonEmphasis,
  GraphPersonFocus,
} from "../../model/workspace/graph-person-emphasis";
import type { GraphPersonFocusView } from "../../model/workspace/graph-person-focus";
import type { GraphPersonFocusChange } from "../../model/workspace/graph-person-hover";
import type { GraphPersonLabels } from "../../model/workspace/graph-person-labels";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { GraphPairStroke } from "../../model/workspace/graph-person-strokes";
import type { GraphPersonCover } from "./use-graph-person-camera";

export type GraphPersonCameraCarry = {
  onChange: (viewport: CharacterGraphViewport) => void;
  readCarried: () => Nullable<CharacterGraphViewport>;
};

export type GraphPersonCanvasFocus = {
  active: GraphPersonFocus;
  onFocusChange: (change: GraphPersonFocusChange) => void;
  selection: GraphPersonFocus;
  view: GraphPersonFocusView;
};

export type GraphPersonCanvasScene = GraphPersonSceneBase & {
  focus: GraphPersonCanvasFocus;
  lineIds: ReadonlySet<string>;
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
