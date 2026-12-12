"use client";

import type { Nullable } from "@app/shared";

import { useLayoutEffect, useState } from "react";

export const CHARACTER_HUB_LAYOUT = {
  leaveMargin: 24,
  railFrom: 960,
} as const;

export type CharacterHubLayout = "narrow" | "wide";

export function toCharacterHubLayout(
  width: number,
  previous?: CharacterHubLayout,
): CharacterHubLayout {
  const railFrom =
    previous === "wide"
      ? CHARACTER_HUB_LAYOUT.railFrom - CHARACTER_HUB_LAYOUT.leaveMargin
      : CHARACTER_HUB_LAYOUT.railFrom;
  return width >= railFrom ? "wide" : "narrow";
}

export function useCharacterHubLayout(): {
  element: Nullable<HTMLElement>;
  layout: CharacterHubLayout;
  ref: (element: Nullable<HTMLElement>) => void;
} {
  const [element, setElement] = useState<Nullable<HTMLElement>>(null);
  const [layout, setLayout] = useState<CharacterHubLayout>("narrow");

  useLayoutEffect(() => {
    if (element === null) return;
    const measure = () =>
      setLayout((previous) => toCharacterHubLayout(element.clientWidth, previous));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { element, layout, ref: setElement };
}
