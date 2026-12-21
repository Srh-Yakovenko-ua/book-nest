"use client";

import type { BookCharacterView, CharacterRevealFieldKey } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useId } from "react";

import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { FormSection } from "@/features/books";

import { formatAudioPosition } from "../model/character-first-appearance";
import { BOOK_CHARACTER_STATUS, explicitStatus } from "../model/character-options";
import {
  type CharacterRevealControl,
  isFieldHidden,
  revealPropsOf,
} from "../model/character-spoiler";
import { CharacterClampedText } from "./character-clamped-text";
import { CharacterHiddenGroupNotice } from "./character-hidden-group-notice";
import { CharacterSpoilerField } from "./character-spoiler-field";
import { SpoilerRevealButton } from "./spoiler-reveal-button";

type BookFieldsProps = {
  appearance: BookCharacterView;
  reveal: CharacterRevealControl;
};

type BookTextFieldKey = Extract<
  CharacterRevealFieldKey,
  "appearanceNotes" | "description" | "personalImpression"
>;

const DIGITS_ONLY = /^\d+$/;

export function BookFirstAppearancePosition({ appearance }: { appearance: BookCharacterView }) {
  const t = useTranslations("characters.page");
  const chapter = appearance.firstAppearanceChapter;
  const positions = [
    chapter === null
      ? null
      : DIGITS_ONLY.test(chapter)
        ? t("firstAppearanceChapter", { chapter })
        : chapter,
    appearance.firstAppearancePage === null
      ? null
      : t("firstAppearancePage", { page: appearance.firstAppearancePage }),
    appearance.firstAppearanceAudioSeconds === null
      ? null
      : t("firstAppearanceAudio", {
          time: formatAudioPosition(appearance.firstAppearanceAudioSeconds),
        }),
  ].filter((position) => position !== null);

  return (
    <BookTraitCell label={t("firstAppearance")}>
      <ul className="flex flex-wrap gap-1.5">
        {positions.map((position) => (
          <li
            className="rounded-full border border-border bg-secondary/40 px-2.5 py-0.5 text-xs font-medium break-words text-foreground tabular-nums"
            key={position}
          >
            {position}
          </li>
        ))}
      </ul>
    </BookTraitCell>
  );
}

export function BookNarratorField({ appearance, reveal }: BookFieldsProps) {
  const t = useTranslations("characters.page");
  const tSpoiler = useTranslations("characters.spoiler");
  const tNarrator = useTranslations("characters.narratorType");
  const unreliableHidden = isFieldHidden(appearance.hiddenFields, "unreliableNarrator");
  const unreliableLabel =
    appearance.isUnreliableNarrator === true ? (
      <p className="text-muted-foreground">{t("unreliableNarrator")}</p>
    ) : null;

  return (
    <BookTraitCell label={t("narrator")}>
      {appearance.narratorType === null ? null : <p>{tNarrator(appearance.narratorType)}</p>}
      {unreliableHidden || reveal.isRevealed("unreliableNarrator") ? (
        <CharacterSpoilerField
          hidden={unreliableHidden}
          label={tSpoiler("narratorReliability")}
          reveal={revealPropsOf(reveal, "unreliableNarrator")}
        >
          {unreliableLabel}
        </CharacterSpoilerField>
      ) : (
        unreliableLabel
      )}
    </BookTraitCell>
  );
}

export function BookRolesField({ appearance, reveal }: BookFieldsProps) {
  const t = useTranslations("characters.page");
  const tRole = useTranslations("characters.roleType");
  const labelId = useId();

  return (
    <div aria-labelledby={labelId} className="flex flex-col gap-2" role="group">
      <span
        className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
        id={labelId}
      >
        {t("roles")}
      </span>
      {appearance.roles.length === 0 ? null : (
        <ul className="flex flex-wrap gap-1.5">
          {appearance.roles.map((role) => (
            <li className="max-w-full" key={role.id}>
              <Badge className="h-auto max-w-full whitespace-normal" variant="secondary">
                {role.roleType === "custom" && role.customRole !== null
                  ? role.customRole
                  : tRole(role.roleType)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <CharacterHiddenGroupNotice
        hidden={isFieldHidden(appearance.hiddenFields, "roles")}
        reveal={revealPropsOf(reveal, "roles")}
      />
    </div>
  );
}

export function BookStatusField({ appearance, reveal }: BookFieldsProps) {
  const t = useTranslations("characters.page");
  const tStatus = useTranslations("characters.status");
  const status = explicitStatus(appearance.status);
  const statusText =
    status === null
      ? null
      : status === BOOK_CHARACTER_STATUS.custom
        ? (appearance.statusCustomText ?? tStatus(status))
        : tStatus(status);

  return (
    <CharacterSpoilerField
      hidden={isFieldHidden(appearance.hiddenFields, "status")}
      label={t("status")}
      reveal={revealPropsOf(reveal, "status")}
    >
      {statusText}
    </CharacterSpoilerField>
  );
}

export function BookTraitCell({ children, label }: { children: ReactNode; label: string }) {
  const labelId = useId();

  return (
    <div aria-labelledby={labelId} className="flex flex-col gap-1" role="group">
      <span
        className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
        id={labelId}
      >
        {label}
      </span>
      <div className="text-sm leading-relaxed break-words text-foreground">{children}</div>
    </div>
  );
}

export function CharacterAboutSection({ appearance, reveal }: BookFieldsProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books");
  const tEdit = useTranslations("characters.edit");
  const note = appearance.firstAppearanceNote?.trim() ?? "";
  const fields = [
    hasBookText(appearance, "description") ? (
      <BookDescriptionField appearance={appearance} key="description" reveal={reveal} />
    ) : null,
    hasBookText(appearance, "appearanceNotes") ? (
      <BookTextField
        appearance={appearance}
        field="appearanceNotes"
        key="appearanceNotes"
        label={t("appearanceNotes")}
        reveal={reveal}
      />
    ) : null,
    note.length === 0 ? null : (
      <BookTraitCell key="firstAppearanceNote" label={tEdit("firstAppearanceNote")}>
        <p className="whitespace-pre-line">{note}</p>
      </BookTraitCell>
    ),
  ].filter((field) => field !== null);

  if (fields.length === 0) return null;

  return (
    <FormSection icon="book-open-text" title={tBooks("about")}>
      {fields.map((field, index) => (
        <Fragment key={field.key}>
          {index === 0 ? null : <Separator />}
          {field}
        </Fragment>
      ))}
    </FormSection>
  );
}

export function hasBookImpression(appearance: BookCharacterView): boolean {
  return hasBookText(appearance, "personalImpression");
}

export function hasFirstAppearancePosition(appearance: BookCharacterView): boolean {
  return (
    appearance.firstAppearanceChapter !== null ||
    appearance.firstAppearancePage !== null ||
    appearance.firstAppearanceAudioSeconds !== null
  );
}

export function hasNarrator(appearance: BookCharacterView): boolean {
  return (
    appearance.isPovCharacter &&
    (appearance.narratorType !== null ||
      appearance.isUnreliableNarrator === true ||
      isFieldHidden(appearance.hiddenFields, "unreliableNarrator"))
  );
}

export function hasRoles(appearance: BookCharacterView): boolean {
  return appearance.roles.length > 0 || isFieldHidden(appearance.hiddenFields, "roles");
}

export function hasStatus(appearance: BookCharacterView): boolean {
  return (
    explicitStatus(appearance.status) !== null || isFieldHidden(appearance.hiddenFields, "status")
  );
}

function BookDescriptionField({ appearance, reveal }: BookFieldsProps) {
  const t = useTranslations("characters.page");

  if (isFieldHidden(appearance.hiddenFields, "description")) {
    return (
      <CharacterSpoilerField
        hidden
        label={t("descriptionLabel")}
        reveal={revealPropsOf(reveal, "description")}
      >
        {null}
      </CharacterSpoilerField>
    );
  }

  return (
    <div
      aria-label={t("bookDescription")}
      className="flex flex-col items-start gap-2 text-sm leading-relaxed text-foreground"
      role="group"
    >
      <div className="w-full">
        <CharacterClampedText
          defaultExpanded={reveal.isRevealed("description")}
          text={appearance.description?.trim() ?? ""}
        />
      </div>
      <SpoilerRevealButton hidden={false} reveal={revealPropsOf(reveal, "description")} />
    </div>
  );
}

function BookTextField({
  appearance,
  field,
  label,
  reveal,
}: {
  appearance: BookCharacterView;
  field: BookTextFieldKey;
  label: string;
  reveal: CharacterRevealControl;
}) {
  const hidden = isFieldHidden(appearance.hiddenFields, field);
  const text = appearance[field]?.trim() ?? "";
  if (!hidden && text.length === 0) return null;

  return (
    <CharacterSpoilerField hidden={hidden} label={label} reveal={revealPropsOf(reveal, field)}>
      <CharacterClampedText defaultExpanded={reveal.isRevealed(field)} text={text} />
    </CharacterSpoilerField>
  );
}

function hasBookText(appearance: BookCharacterView, field: BookTextFieldKey): boolean {
  return (
    isFieldHidden(appearance.hiddenFields, field) || (appearance[field]?.trim() ?? "").length > 0
  );
}
