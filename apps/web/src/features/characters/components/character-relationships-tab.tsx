"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type {
  CharacterRelationshipScope,
  RelationshipListAuthoringActions,
} from "@/features/character-relationships";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { RelationshipList } from "@/features/character-relationships";

import type { CharacterRelationshipContext } from "../model/character-relationship-context";

import { relationshipContextBookIdOf } from "../model/character-relationship-context";

type CharacterRelationshipsTabProps = {
  actions: RelationshipListAuthoringActions;
  bookOptions: readonly { id: string; title: string }[];
  context: CharacterRelationshipContext;
  onShowAll: () => void;
  scope: CharacterRelationshipScope;
};

type RelationshipContextBarProps = {
  onShowAll: () => void;
  title: string;
};

export function CharacterRelationshipsTab({
  actions,
  bookOptions,
  context,
  onShowAll,
  scope,
}: CharacterRelationshipsTabProps) {
  if (context.kind === "unknown") return <RelationshipContextRecovery onShowAll={onShowAll} />;

  return (
    <>
      {context.kind === "book" ? (
        <RelationshipContextBar onShowAll={onShowAll} title={context.appearance.book.title} />
      ) : null}
      <RelationshipList
        bookOptions={bookOptions}
        key={relationshipContextBookIdOf(context) ?? "global"}
        scope={scope}
        {...actions}
      />
    </>
  );
}

function RelationshipContextBar({ onShowAll, title }: RelationshipContextBarProps) {
  const t = useTranslations("characters.page.hub.relationshipsContext");

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex min-w-0 items-start gap-2 text-sm text-foreground">
        <UiIcon className="mt-0.5 shrink-0 text-icon" name="book" size={14} />
        <span className="min-w-0 wrap-anywhere">{t("active", { title })}</span>
      </p>
      <Button className="self-start sm:self-auto" onClick={onShowAll} size="sm" variant="outline">
        <UiIcon name="globe" size={14} />
        {t("showAll")}
      </Button>
    </div>
  );
}

function RelationshipContextRecovery({
  onShowAll,
}: Pick<RelationshipContextBarProps, "onShowAll">) {
  const t = useTranslations("characters.page.hub.relationshipsContext");
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/60 px-6 py-10 text-center"
    >
      <span className="grid size-12 place-items-center rounded-full bg-accent text-icon">
        <UiIcon name="lock" size={20} />
      </span>
      <h2 className="font-heading text-lg font-semibold text-ink" id={titleId}>
        {t("unknownTitle")}
      </h2>
      <p className="max-w-md text-sm text-muted-foreground">{t("unknownDescription")}</p>
      <Button onClick={onShowAll} size="sm" variant="secondary">
        <UiIcon name="globe" size={14} />
        {t("showAll")}
      </Button>
    </section>
  );
}
