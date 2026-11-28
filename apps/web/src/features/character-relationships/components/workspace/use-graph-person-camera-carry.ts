"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";

import { useEffect, useRef } from "react";

import type { GraphPersonCameraCarry } from "./graph-person-scene-context";

type CarriedPersonCamera = {
  cameraKey: string;
  sceneKey: string;
  viewport: CharacterGraphViewport;
};

type PersonCameraScene = {
  hasSavedViewport: boolean;
  sceneKey: string;
};

export function useGraphPersonCameraCarry(cameraKey: string) {
  const carried = useRef<Nullable<CarriedPersonCamera>>(null);

  useEffect(() => {
    if (carried.current?.cameraKey !== cameraKey) carried.current = null;
  }, [cameraKey]);

  return {
    drop: () => {
      carried.current = null;
    },
    toCarry: ({ hasSavedViewport, sceneKey }: PersonCameraScene): GraphPersonCameraCarry => ({
      onChange: (viewport) => {
        carried.current = { cameraKey, sceneKey, viewport };
      },
      readCarried: () => {
        const camera = carried.current;
        if (camera === null || camera.cameraKey !== cameraKey) return null;
        if (camera.sceneKey !== sceneKey && hasSavedViewport) return null;
        return camera.viewport;
      },
    }),
  };
}
