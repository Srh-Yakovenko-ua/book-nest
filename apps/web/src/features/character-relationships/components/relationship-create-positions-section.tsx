"use client";

import type { UseFormRegister } from "react-hook-form";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
  RelationshipFormInput,
} from "../model/relationship-form-schema";

import { RelationshipCreateSubsection } from "./relationship-create-subsection";
import { RelationshipPositionFields } from "./relationship-position-fields";

type RelationshipCreatePositionsSectionProps = {
  control: RelationshipFormControl;
  endingsRevealed: boolean;
  errors: RelationshipFormErrors;
  onAddEndings: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  register: UseFormRegister<RelationshipFormInput>;
};

export function RelationshipCreatePositionsSection({
  control,
  endingsRevealed,
  errors,
  onAddEndings,
  onOpenChange,
  open,
  register,
}: RelationshipCreatePositionsSectionProps) {
  const t = useTranslations("relationships.editor.positions");
  const [endedChapter, endedPage, endedAudio] = useWatch({
    control,
    name: ["bookState.endedChapter", "bookState.endedPage", "bookState.endedAudio"],
  });
  const bookStateErrors = errors.bookState;
  const hasEndedValue = endedChapter !== "" || endedPage !== null || endedAudio !== "";
  const hasEndedError =
    bookStateErrors?.endedChapter !== undefined ||
    bookStateErrors?.endedPage !== undefined ||
    bookStateErrors?.endedAudio !== undefined;
  const showsEndings = endingsRevealed || hasEndedValue || hasEndedError;

  return (
    <RelationshipCreateSubsection heading={t("section")} onOpenChange={onOpenChange} open={open}>
      <RelationshipPositionFields
        control={control}
        edge="introduced"
        errors={errors}
        register={register}
      />
      {showsEndings ? (
        <RelationshipPositionFields
          control={control}
          edge="ended"
          errors={errors}
          register={register}
        />
      ) : (
        <Button
          className="self-start text-primary max-sm:min-h-11"
          onClick={onAddEndings}
          type="button"
          variant="ghost"
        >
          <Plus aria-hidden />
          {t("addEnded")}
        </Button>
      )}
      <p className="text-xs text-muted-foreground">{t("chapterHint")}</p>
    </RelationshipCreateSubsection>
  );
}
