"use client";

import type { Nullable } from "@app/shared";

import { useState } from "react";

import type { RelationshipBookChoice, RelationshipBookStep } from "./relationship-book-step";

export function useRelationshipEditBookStep({
  bookId,
  step,
}: {
  bookId: Nullable<string>;
  step: RelationshipBookStep;
}) {
  const listedChoice = findListedChoice({ bookId, step });
  const [retainedChoice, setRetainedChoice] = useState(listedChoice);

  if (listedChoice !== null && !isSameChoice({ choice: listedChoice, other: retainedChoice })) {
    setRetainedChoice(listedChoice);
  }

  const shownStep = withRetainedChoice({
    bookId,
    retainedChoice: listedChoice ?? retainedChoice,
    step,
  });

  return {
    selectedTitle: toSelectedTitle({ bookId, step: shownStep }),
    step: shownStep,
  };
}

function findListedChoice({
  bookId,
  step,
}: {
  bookId: Nullable<string>;
  step: RelationshipBookStep;
}): Nullable<RelationshipBookChoice> {
  if (bookId === null || step.kind === "fixed") return null;
  return step.options.find((option) => option.id === bookId) ?? null;
}

function isSameChoice({
  choice,
  other,
}: {
  choice: RelationshipBookChoice;
  other: Nullable<RelationshipBookChoice>;
}): boolean {
  return other !== null && other.id === choice.id && other.title === choice.title;
}

function toSelectedTitle({
  bookId,
  step,
}: {
  bookId: Nullable<string>;
  step: RelationshipBookStep;
}): Nullable<string> {
  if (bookId === null) return null;
  if (step.kind === "fixed") return step.book.title;
  return step.options.find((option) => option.id === bookId)?.title ?? null;
}

function withRetainedChoice({
  bookId,
  retainedChoice,
  step,
}: {
  bookId: Nullable<string>;
  retainedChoice: Nullable<RelationshipBookChoice>;
  step: RelationshipBookStep;
}): RelationshipBookStep {
  if (step.kind === "fixed" || retainedChoice === null || retainedChoice.id !== bookId) {
    return step;
  }
  if (step.options.some((option) => option.id === bookId)) return step;
  return { ...step, options: [...step.options, retainedChoice] };
}
