import type { Nullable } from "@app/shared";
import type { KeyboardEvent } from "react";

export function hasHighlightedOption(list: Nullable<HTMLElement>): boolean {
  return list !== null && list.querySelector('[cmdk-item][aria-selected="true"]') !== null;
}

export function pressButtonOnEnter(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Enter" || !(event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  event.target.click();
}
