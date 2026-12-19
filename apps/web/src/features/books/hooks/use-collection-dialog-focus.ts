"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useEffect, useRef } from "react";

const COLLECTION_FOCUS = {
  collection: "[data-book-collection]",
  itemControls: ["[aria-haspopup='menu']", "a[href]"],
} as const;

type CollectionDialogFocusOptions = {
  fallbackRef: RefObject<Nullable<HTMLElement>>;
  isDialogOpen: boolean;
  itemsKey: string;
};

type DialogOpener = {
  neighbours: readonly Element[];
  opener: HTMLElement;
};

export function useCollectionDialogFocus({
  fallbackRef,
  isDialogOpen,
  itemsKey,
}: CollectionDialogFocusOptions) {
  const dialogOpenerRef = useRef<Nullable<DialogOpener>>(null);

  useEffect(() => {
    const dialogOpener = dialogOpenerRef.current;
    if (isDialogOpen || dialogOpener === null) return;
    focusOpenerOrNext({ dialogOpener, fallback: fallbackRef.current });
    forgetOpenerOnceFocusMovesOn({ dialogOpener, dialogOpenerRef });
  }, [fallbackRef, isDialogOpen]);

  useEffect(() => {
    const dialogOpener = dialogOpenerRef.current;
    if (dialogOpener === null || dialogOpener.opener.isConnected || !isFocusLost()) return;
    dialogOpenerRef.current = null;
    focusOpenerOrNext({ dialogOpener, fallback: fallbackRef.current });
  }, [fallbackRef, itemsKey]);

  return {
    rememberOpener: (opener: Nullable<HTMLElement>) => {
      dialogOpenerRef.current =
        opener === null ? null : { neighbours: neighbourItems(opener), opener };
    },
  };
}

function focusOpenerOrNext({
  dialogOpener,
  fallback,
}: {
  dialogOpener: DialogOpener;
  fallback: Nullable<HTMLElement>;
}) {
  if (tryFocus({ element: dialogOpener.opener, preventScroll: true })) return;
  const neighbourControl = dialogOpener.neighbours
    .flatMap(itemControls)
    .find((control) => tryFocus({ element: control, preventScroll: false }));
  if (neighbourControl !== undefined || fallback === null) return;
  tryFocus({ element: fallback, preventScroll: true });
}

function forgetOpenerOnceFocusMovesOn({
  dialogOpener,
  dialogOpenerRef,
}: {
  dialogOpener: DialogOpener;
  dialogOpenerRef: RefObject<Nullable<DialogOpener>>;
}) {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement) || focused === document.body) return;
  focused.addEventListener(
    "focusout",
    () => {
      if (focused.isConnected && dialogOpenerRef.current === dialogOpener) {
        dialogOpenerRef.current = null;
      }
    },
    { once: true },
  );
}

function isFocusLost() {
  return document.activeElement === null || document.activeElement === document.body;
}

function itemControls(item: Element): HTMLElement[] {
  return COLLECTION_FOCUS.itemControls.flatMap((selector) =>
    [...item.querySelectorAll(selector)].filter(
      (control): control is HTMLElement => control instanceof HTMLElement,
    ),
  );
}

function neighbourItems(opener: HTMLElement): Element[] {
  const collection = opener.closest(COLLECTION_FOCUS.collection);
  const item =
    collection === null
      ? undefined
      : [...collection.children].find((child) => child.contains(opener));
  if (item === undefined) return [];
  return [item.nextElementSibling, item.previousElementSibling].filter(
    (sibling): sibling is Element => sibling !== null,
  );
}

function tryFocus({ element, preventScroll }: { element: HTMLElement; preventScroll: boolean }) {
  if (!element.isConnected) return false;
  element.focus({ preventScroll });
  return document.activeElement === element;
}
