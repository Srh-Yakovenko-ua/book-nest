"use client";

import type { Nullable } from "@app/shared";

import { Fragment, useLayoutEffect, useRef, useState } from "react";

const HYPHENATION = {
  cyrillic: /\p{Script=Cyrillic}/u,
  fitTolerancePx: 1,
  inlineDisplays: ["inline", "contents"],
  wordBoundary: /(?<=[\s\-–—])/u,
};

type HyphenatedNameProps = {
  text: string;
};

export function HyphenatedName({ text }: HyphenatedNameProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [oversizedWords, setOversizedWords] = useState<readonly string[]>([]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const container = blockContainerOf(element);
    if (container === null) return;

    let isActive = true;
    const measure = () => {
      if (!isActive) return;
      const next = findOversizedWords({ container, element, text });
      setOversizedWords((current) => (hasSameWords(current, next) ? current : next));
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(container);
    if ("fonts" in document) void document.fonts.ready.then(measure);

    return () => {
      isActive = false;
      observer.disconnect();
    };
  }, [text]);

  return (
    <span ref={ref}>
      {oversizedWords.length === 0
        ? text
        : splitWords(text).map((word, index) =>
            oversizedWords.includes(word) ? (
              <Fragment key={index}>
                <span className="break-words hyphens-auto" lang={wordLanguage(word)}>
                  {word.trimEnd()}
                </span>
                {word.slice(word.trimEnd().length)}
              </Fragment>
            ) : (
              <Fragment key={index}>{word}</Fragment>
            ),
          )}
    </span>
  );
}

function blockContainerOf(element: HTMLElement): Nullable<HTMLElement> {
  let container = element.parentElement;
  while (
    container !== null &&
    HYPHENATION.inlineDisplays.includes(getComputedStyle(container).display)
  ) {
    container = container.parentElement;
  }
  return container;
}

function contentWidthOf(container: HTMLElement): number {
  const style = getComputedStyle(container);
  return (
    container.clientWidth -
    (Number.parseFloat(style.paddingLeft) || 0) -
    (Number.parseFloat(style.paddingRight) || 0)
  );
}

function findOversizedWords({
  container,
  element,
  text,
}: {
  container: HTMLElement;
  element: HTMLElement;
  text: string;
}): readonly string[] {
  const width = contentWidthOf(container);
  if (width <= 0) return [];
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) return [];

  const style = getComputedStyle(element);
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

  const letterSpacing = Number.parseFloat(style.letterSpacing) || 0;

  return splitWords(text).filter((word) => {
    const visibleWord = word.trimEnd();
    const wordWidth = context.measureText(visibleWord).width + visibleWord.length * letterSpacing;
    return wordWidth > width + HYPHENATION.fitTolerancePx;
  });
}

function hasSameWords(current: readonly string[], next: readonly string[]): boolean {
  return current.length === next.length && current.every((word, index) => word === next[index]);
}

function splitWords(text: string): string[] {
  return text.split(HYPHENATION.wordBoundary);
}

function wordLanguage(word: string): "en" | "uk" {
  return HYPHENATION.cyrillic.test(word) ? "uk" : "en";
}
