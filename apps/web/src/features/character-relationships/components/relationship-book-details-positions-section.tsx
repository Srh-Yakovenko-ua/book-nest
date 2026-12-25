"use client";

import type { Nullable } from "@app/shared";
import type { UseFormRegister } from "react-hook-form";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { FormSectionCard } from "@/components/ui/form-section-card";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
  RelationshipFormInput,
} from "../model/relationship-form-schema";

import { RelationshipPositionFields } from "./relationship-position-fields";

const BOOK_DETAILS_POSITIONS_SECTION = {
  separators: { edge: "; ", part: " · " },
} as const;

type RelationshipBookDetailsPositionsSectionProps = {
  control: RelationshipFormControl;
  endingsRevealed: boolean;
  errors: RelationshipFormErrors;
  onAddEndings: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  register: UseFormRegister<RelationshipFormInput>;
};

type RelationshipPositionDraft = {
  audio: string;
  chapter: string;
  page: Nullable<number>;
};

export function RelationshipBookDetailsPositionsSection({
  control,
  endingsRevealed,
  errors,
  onAddEndings,
  onOpenChange,
  open,
  register,
}: RelationshipBookDetailsPositionsSectionProps) {
  const t = useTranslations("relationships.editor.positions");
  const [
    status,
    introducedChapter,
    introducedPage,
    introducedAudio,
    endedChapter,
    endedPage,
    endedAudio,
  ] = useWatch({
    control,
    name: [
      "bookState.status",
      "bookState.introducedChapter",
      "bookState.introducedPage",
      "bookState.introducedAudio",
      "bookState.endedChapter",
      "bookState.endedPage",
      "bookState.endedAudio",
    ],
  });
  const bookStateErrors = errors.bookState;
  const hasEndedValue = endedChapter !== "" || endedPage !== null || endedAudio !== "";
  const hasEndedError =
    bookStateErrors?.endedChapter !== undefined ||
    bookStateErrors?.endedPage !== undefined ||
    bookStateErrors?.endedAudio !== undefined;
  const showsEndings = endingsRevealed || status === "ended" || hasEndedValue || hasEndedError;
  const introducedText = toPositionText({
    audio: introducedAudio,
    chapter: introducedChapter,
    page: introducedPage,
  });
  const endedText = toPositionText({ audio: endedAudio, chapter: endedChapter, page: endedPage });
  const summaryEdges = [
    introducedText === null ? null : t("summaryIntroduced", { position: introducedText }),
    endedText === null ? null : t("summaryEnded", { position: endedText }),
  ].filter((edge) => edge !== null);
  const summary =
    summaryEdges.length === 0
      ? t("summaryEmpty")
      : summaryEdges.join(BOOK_DETAILS_POSITIONS_SECTION.separators.edge);

  function toPositionText({ audio, chapter, page }: RelationshipPositionDraft): Nullable<string> {
    const parts = [
      chapter.trim() === "" ? null : t("summaryChapter", { chapter: chapter.trim() }),
      page === null ? null : t("summaryPage", { page: String(page) }),
      audio.trim() === "" ? null : t("summaryAudio", { audio: audio.trim() }),
    ].filter((part) => part !== null);
    return parts.length === 0 ? null : parts.join(BOOK_DETAILS_POSITIONS_SECTION.separators.part);
  }

  return (
    <FormSectionCard
      collapse={{ onOpenChange, open, summary }}
      headingLevel={4}
      icon="bookmark"
      title={t("section")}
      variant="row"
    >
      <RelationshipPositionFields
        control={control}
        edge="introduced"
        errors={errors}
        hint={t("introducedPrompt")}
        isMarkerUncomparable={isMarkerUncomparable({
          audio: introducedAudio,
          chapter: introducedChapter,
          page: introducedPage,
        })}
        legend={t("introducedHeading")}
        register={register}
      />
      {showsEndings ? (
        <RelationshipPositionFields
          control={control}
          edge="ended"
          errors={errors}
          hint={t("endedPrompt")}
          isMarkerUncomparable={isMarkerUncomparable({
            audio: endedAudio,
            chapter: endedChapter,
            page: endedPage,
          })}
          legend={t("endedHeading")}
          register={register}
        />
      ) : (
        <Button
          className="self-start text-primary max-sm:min-h-11"
          onClick={onAddEndings}
          size="card"
          type="button"
          variant="ghost"
        >
          <Plus aria-hidden />
          {t("addEnded")}
        </Button>
      )}
    </FormSectionCard>
  );
}

function isMarkerUncomparable({ audio, chapter, page }: RelationshipPositionDraft): boolean {
  return page === null && (chapter.trim() !== "" || audio.trim() !== "");
}
