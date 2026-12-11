"use client";

import type { Nullable } from "@app/shared";

import { useLayoutEffect, useState } from "react";

import type { CharacterDetailsTab } from "./character-routes";

export const CHARACTER_HUB_LAYOUT = {
  leaveMargin: 24,
  mediumFrom: 960,
  wideFrom: 1152,
} as const;

export type CharacterHubLayout = "medium" | "narrow" | "wide";

export function showsCharacterRail({
  layout,
  tab,
}: {
  layout: CharacterHubLayout;
  tab: CharacterDetailsTab;
}): boolean {
  if (tab === "notes") return false;
  return layout === "wide" || (layout === "medium" && tab === "overview");
}

export function toCharacterHubLayout(
  width: number,
  previous?: CharacterHubLayout,
): CharacterHubLayout {
  const reaches = (layout: CharacterHubLayout, from: number) =>
    width >= (layout === previous ? from - CHARACTER_HUB_LAYOUT.leaveMargin : from);

  if (reaches("wide", CHARACTER_HUB_LAYOUT.wideFrom)) return "wide";
  return reaches("medium", CHARACTER_HUB_LAYOUT.mediumFrom) ? "medium" : "narrow";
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
