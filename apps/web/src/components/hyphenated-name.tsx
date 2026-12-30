"use client";

import type { Nullable } from "@app/shared";

import { useLayoutEffect, useRef, useState } from "react";

import { joinWithSoftHyphens, splitSyllables } from "@/lib/syllables";

const HYPHENATION = {
  fitTolerancePx: 1,
  hyphen: "-",
  inlineDisplays: ["inline", "contents"],
  wordBoundary: /(?<=[\s\-–—])/u,
};

type HyphenatedNameProps = {
  minColumnPx?: number;
  text: string;
};

export function HyphenatedName({ minColumnPx = 0, text }: HyphenatedNameProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [hyphenatedWords, setHyphenatedWords] = useState<readonly string[]>([]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const container = blockContainerOf(element);
    if (container === null) return;

    let isActive = true;
    const measure = () => {
      if (!isActive) return;
      const next = findHyphenatedWords({ container, element, minColumnPx, text });
      setHyphenatedWords((current) => (hasSameWords(current, next) ? current : next));
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(container);
    if ("fonts" in document) void document.fonts.ready.then(measure);

    return () => {
      isActive = false;
      observer.disconnect();
    };
  }, [minColumnPx, text]);

  return (
    <span ref={ref}>
      {hyphenatedWords.length === 0 ? (
        text
      ) : (
        <>
          <span className="sr-only select-none">{text}</span>
          <span aria-hidden>
            {splitWords(text)
              .map((word) =>
                hyphenatedWords.includes(word) ? joinWithSoftHyphens(splitSyllables(word)) : word,
              )
              .join("")}
          </span>
        </>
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

function findHyphenatedWords({
  container,
  element,
  minColumnPx,
  text,
}: {
  container: HTMLElement;
  element: HTMLElement;
  minColumnPx: number;
  text: string;
}): readonly string[] {
  const width = contentWidthOf(container);
  if (width <= 0 || width < minColumnPx) return [];
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) return [];

  const style = getComputedStyle(element);
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

  const letterSpacing = Number.parseFloat(style.letterSpacing) || 0;
  const fits = (part: string) =>
    context.measureText(part).width + part.length * letterSpacing <=
    width + HYPHENATION.fitTolerancePx;

  const oversizedWords = splitWords(text).filter((word) => !fits(word.trimEnd()));
  const splittableWords = oversizedWords.filter((word) => splitSyllables(word).length > 1);

  return splittableWords.every((word) => fitsBySyllables({ fits, word })) ? splittableWords : [];
}

function fitsBySyllables({
  fits,
  word,
}: {
  fits: (part: string) => boolean;
  word: string;
}): boolean {
  const syllables = splitSyllables(word.trimEnd());
  return syllables.every((syllable, index) =>
    fits(index === syllables.length - 1 ? syllable : syllable + HYPHENATION.hyphen),
  );
}

function hasSameWords(current: readonly string[], next: readonly string[]): boolean {
  return current.length === next.length && current.every((word, index) => word === next[index]);
}

function splitWords(text: string): string[] {
  return text.split(HYPHENATION.wordBoundary);
}
