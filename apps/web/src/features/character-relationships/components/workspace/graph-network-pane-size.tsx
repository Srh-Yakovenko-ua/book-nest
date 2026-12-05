"use client";

import { useStore } from "@xyflow/react";
import { useEffect } from "react";

import { useGraphNetworkScene } from "./graph-network-scene-context";

export function GraphNetworkPaneSize() {
  const { onPaneSizeChange } = useGraphNetworkScene();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);

  useEffect(() => {
    if (width === 0 || height === 0) return;
    onPaneSizeChange({ height, width });
  }, [height, onPaneSizeChange, width]);

  return null;
}
