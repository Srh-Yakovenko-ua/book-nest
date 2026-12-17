"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type {
  RelationshipEmptyScope,
  RelationshipListAuthoringActions,
  RelationshipScope,
} from "@/features/character-relationships";
import type { ContentVisibility } from "@/lib/content-state";

import { RelationshipList } from "@/features/character-relationships";
import { assertNever } from "@/lib/assert-never";

import type { CreationAvailability } from "../model/book-characters-availability";

export type BookRelationshipScope = Extract<RelationshipScope, { kind: "book" }>;

type BookRelationshipListProps = {
  actions: RelationshipListAuthoringActions;
  countError: Nullable<RefetchErrorState>;
  creation: CreationAvailability;
  onAddCharacter: () => void;
  onRetryAvailability: () => void;
  scope: BookRelationshipScope;
  visibility: ContentVisibility;
};

export function BookRelationshipList({
  actions,
  countError,
  creation,
  onAddCharacter,
  onRetryAvailability,
  scope,
  visibility,
}: BookRelationshipListProps) {
  const t = useTranslations("characters");

  function toEmptyScope(): RelationshipEmptyScope | undefined {
    switch (creation) {
      case "available":
        return undefined;
      case "error":
        return { kind: "error", onRetry: onRetryAvailability };
      case "insufficient":
        return {
          kind: "custom",
          onPrimary: onAddCharacter,
          state: {
            desc: t("needsSecond.description"),
            illu: "character-relationships/person-guided-start",
            primary: { icon: "plus", label: t("empty.add") },
            title: t("needsSecond.title"),
          },
        };
      case "pending":
        return { kind: "loading" };
      default:
        return assertNever(creation);
    }
  }

  return (
    <RelationshipList
      {...actions}
      banner={{ message: t("states.countError"), state: countError }}
      emptyScope={toEmptyScope()}
      onCreate={creation === "available" ? actions.onCreate : undefined}
      scope={scope}
      visibility={visibility}
    />
  );
}
