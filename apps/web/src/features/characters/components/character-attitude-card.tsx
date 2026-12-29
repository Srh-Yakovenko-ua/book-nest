"use client";

import type {
  BookCharacterView,
  CharacterAttitude,
  CharacterDetailsView,
  Nullable,
} from "@app/shared";
import type { KeyboardEvent, ReactNode, Ref } from "react";

import { CharacterAttitudeSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormSection } from "@/features/books";

import { ATTITUDE_OPTIONS } from "../model/character-options";
import { useBookAttitudeChoice } from "../model/use-book-attitude-choice";
import { useGlobalAttitudeChoice } from "../model/use-global-attitude-choice";
import { CharacterRailCard } from "./character-rail-card";

type AttitudeChoice = {
  attitude: Nullable<CharacterAttitude>;
  choose: (attitude: Nullable<CharacterAttitude>) => void;
  locked: boolean;
};

type AttitudeSelectProps = {
  children: ReactNode;
  clear?: { label: string; onClear: () => void };
  describedBy?: string;
  id: string;
  locked: boolean;
  onChoose: (value: string) => void;
  onChosenWhileClosed?: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  placeholder?: string;
  triggerRef?: Ref<HTMLButtonElement>;
  value: string;
};

type CharacterAttitudeCardProps = {
  character: CharacterDetailsView;
};

type CharacterBookAttitudeCardProps = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
};

type GlobalAttitudeFieldProps = {
  choice: AttitudeChoice;
  hint?: string;
  inlineEdit?: GlobalAttitudeInlineEdit;
};

type GlobalAttitudeInlineEdit = {
  onCommitted: () => void;
  onListClosed: (event: Event) => void;
  triggerRef: Ref<HTMLButtonElement>;
};

const ATTITUDE_SELECT = {
  inherit: "inherit",
  unset: "",
} as const;

export function CharacterAttitudeCard({ character }: CharacterAttitudeCardProps) {
  const t = useTranslations("characters.page.hub.attitude");
  const globalChoice = useGlobalAttitudeChoice(character);

  return (
    <CharacterRailCard title={t("title")}>
      <GlobalAttitudeField choice={globalChoice} />
    </CharacterRailCard>
  );
}

export function CharacterBookAttitudeCard({
  appearance,
  character,
}: CharacterBookAttitudeCardProps) {
  const t = useTranslations("characters.page.hub.attitude");
  const tAttitude = useTranslations("characters.attitude");
  const bookSelectId = useId();
  const bookHintId = useId();
  const globalChoice = useGlobalAttitudeChoice(character);
  const bookChoice = useBookAttitudeChoice({ appearance, character });

  function effectiveAttitudeHint(): string {
    if (bookChoice.attitude !== null) {
      return t("overrideCurrent", { attitude: tAttitude(bookChoice.attitude) });
    }
    return globalChoice.attitude === null
      ? t("inheritedUnset")
      : t("inheritedCurrent", { attitude: tAttitude(globalChoice.attitude) });
  }

  return (
    <FormSection className="@container" icon="heart" title={t("title")}>
      <div className="flex flex-col gap-4 @md:flex-row @md:items-start @md:gap-6">
        <div className="flex min-w-0 flex-col gap-1.5 @md:flex-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor={bookSelectId}>
            {t("book")}
          </label>
          <AttitudeSelect
            describedBy={bookHintId}
            id={bookSelectId}
            locked={bookChoice.locked}
            onChoose={(value) => bookChoice.choose(toAttitude(value))}
            value={bookChoice.attitude ?? ATTITUDE_SELECT.inherit}
          >
            <SelectItem value={ATTITUDE_SELECT.inherit}>{t("inherit")}</SelectItem>
            <AttitudeItems />
          </AttitudeSelect>
          <p aria-live="polite" className="text-xs text-muted-foreground" id={bookHintId}>
            {effectiveAttitudeHint()}
          </p>
        </div>
        <div className="min-w-0 border-t border-border pt-4 @md:flex-1 @md:border-t-0 @md:border-l @md:pt-0 @md:pl-6">
          <GlobalAttitudeSummary choice={globalChoice} />
        </div>
      </div>
    </FormSection>
  );
}

function AttitudeItems() {
  const tAttitude = useTranslations("characters.attitude");

  return ATTITUDE_OPTIONS.map((option) => (
    <SelectItem key={option} value={option}>
      {tAttitude(option)}
    </SelectItem>
  ));
}

function AttitudeSelect({
  children,
  clear,
  describedBy,
  id,
  locked,
  onChoose,
  onChosenWhileClosed,
  onCloseAutoFocus,
  placeholder,
  triggerRef,
  value,
}: AttitudeSelectProps) {
  const [open, setOpen] = useState(false);

  return (
    <Select
      onOpenChange={(next) => setOpen(next && !locked)}
      onValueChange={(next) => {
        if (locked) return;
        onChoose(next);
        if (!open) onChosenWhileClosed?.();
      }}
      open={open && !locked}
      value={value}
    >
      <SelectTrigger
        aria-busy={locked || undefined}
        aria-describedby={describedBy}
        aria-disabled={locked || undefined}
        className="w-full aria-disabled:cursor-progress aria-disabled:opacity-60"
        id={id}
        ref={triggerRef}
        {...(clear === undefined
          ? {}
          : { clearLabel: clear.label, isClearable: true, onClear: clear.onClear })}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent onCloseAutoFocus={onCloseAutoFocus}>{children}</SelectContent>
    </Select>
  );
}

function GlobalAttitudeField({ choice, hint, inlineEdit }: GlobalAttitudeFieldProps) {
  const t = useTranslations("characters.page.hub.attitude");
  const tCommon = useTranslations("common");
  const tEdit = useTranslations("characters.edit");
  const selectId = useId();
  const hintId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground" htmlFor={selectId}>
        {t("global")}
      </label>
      <AttitudeSelect
        clear={{
          label: tCommon("clear"),
          onClear: () => {
            choice.choose(null);
            inlineEdit?.onCommitted();
          },
        }}
        describedBy={hint === undefined ? undefined : hintId}
        id={selectId}
        locked={choice.locked}
        onChoose={(value) => choice.choose(toAttitude(value))}
        onChosenWhileClosed={inlineEdit?.onCommitted}
        onCloseAutoFocus={inlineEdit?.onListClosed}
        placeholder={tEdit("attitudePlaceholder")}
        triggerRef={inlineEdit?.triggerRef}
        value={choice.attitude ?? ATTITUDE_SELECT.unset}
      >
        <AttitudeItems />
      </AttitudeSelect>
      {hint === undefined ? null : (
        <p className="text-xs text-muted-foreground" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}

function GlobalAttitudeSummary({ choice }: { choice: AttitudeChoice }) {
  const t = useTranslations("characters.page.hub.attitude");
  const tAttitude = useTranslations("characters.attitude");
  const tEdit = useTranslations("characters.edit");
  const [editing, setEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const selectTriggerRef = useRef<HTMLButtonElement>(null);
  const labelId = useId();
  const valueId = useId();
  const hintId = useId();

  function startEditing() {
    if (choice.locked) return;
    flushSync(() => setEditing(true));
    selectTriggerRef.current?.focus();
  }

  function stopEditing() {
    flushSync(() => setEditing(false));
    editButtonRef.current?.focus();
  }

  function stopEditingAfterList(event: Event) {
    event.preventDefault();
    stopEditing();
  }

  function cancelOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    stopEditing();
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-2" onKeyDown={cancelOnEscape} role="presentation">
        <GlobalAttitudeField
          choice={choice}
          hint={t("globalHint")}
          inlineEdit={{
            onCommitted: stopEditing,
            onListClosed: stopEditingAfterList,
            triggerRef: selectTriggerRef,
          }}
        />
        <Button className="self-start" onClick={stopEditing} size="card" variant="ghost">
          {t("cancel")}
        </Button>
      </div>
    );
  }

  return (
    <div aria-labelledby={labelId} className="flex items-start gap-3" role="group">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground" id={labelId}>
          {t("global")}
        </span>
        <p className="text-sm font-medium break-words text-foreground" id={valueId}>
          {choice.attitude === null ? tEdit("attitudePlaceholder") : tAttitude(choice.attitude)}
        </p>
        <p className="text-xs text-muted-foreground" id={hintId}>
          {t("globalHint")}
        </p>
      </div>
      <Button
        aria-describedby={`${valueId} ${hintId}`}
        aria-disabled={choice.locked || undefined}
        aria-label={t("editGlobal")}
        className="shrink-0 aria-disabled:cursor-progress aria-disabled:opacity-60 max-sm:touch-target max-sm:size-10"
        onClick={startEditing}
        ref={editButtonRef}
        size="icon"
        variant="outline"
      >
        <UiIcon name="edit" size={16} />
      </Button>
    </div>
  );
}

function toAttitude(value: string): Nullable<CharacterAttitude> {
  return CharacterAttitudeSchema.safeParse(value).data ?? null;
}
