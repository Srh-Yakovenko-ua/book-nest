"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { CHARACTER_TEXT_MAX } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCloseGuard } from "@/hooks/use-close-guard";
import { applyFieldErrors } from "@/lib/api-errors";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { initials } from "@/lib/initials";

import type {
  CharacterImpressionFormInput,
  CharacterImpressionFormTarget,
  CharacterImpressionFormValues,
} from "../model/character-impression-form";

import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { firstFocusable } from "../model/character-impression-focus";
import {
  buildCharacterImpressionFormSchema,
  characterImpressionFormDefaults,
  toCharacterImpressionInput,
} from "../model/character-impression-form";
import { CharacterImpressionFormFields } from "./character-impression-form-fields";

type CharacterImpressionFormDialogProps = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  focusFallback: () => void;
  onClose: () => void;
  onSpoilerSaved: () => void;
  open: boolean;
  returnFocusRef: RefObject<Nullable<HTMLElement>>;
  target: CharacterImpressionFormTarget;
};

export function CharacterImpressionFormDialog({
  appearance,
  character,
  focusFallback,
  onClose,
  onSpoilerSaved,
  open,
  returnFocusRef,
  target,
}: CharacterImpressionFormDialogProps) {
  const t = useTranslations("characters.page.hub.impressions");
  const updateBookCharacter = useUpdateBookCharacter();
  const isEdit = target.mode === "edit";

  const form = useForm<CharacterImpressionFormInput, unknown, CharacterImpressionFormValues>({
    defaultValues: characterImpressionFormDefaults(target),
    mode: "onChange",
    resolver: zodResolver(
      buildCharacterImpressionFormSchema({
        textRequired: t("form.errors.textRequired"),
        textTooLong: t("form.errors.textTooLong", { max: CHARACTER_TEXT_MAX.longText }),
      }),
    ),
  });
  const {
    control,
    formState: { errors, isDirty, isSubmitting, isValid },
    handleSubmit,
    register,
    setFocus,
  } = form;
  const canSubmit = isValid && !isSubmitting && (!isEdit || isDirty);

  const guard = useCloseGuard({
    focusFallback: () => setFocus("personalImpression"),
    guardHistory: true,
    isDirty,
    isOpen: open,
    isPending: isSubmitting,
    onClose,
  });

  const submit = handleSubmit(async (values) => {
    const scope = captureSession();
    try {
      await updateBookCharacter.mutateAsync({
        bookId: appearance.bookId,
        characterId: character.id,
        input: toCharacterImpressionInput(values),
      });
    } catch (error) {
      if (!isCurrentSession(scope)) return;
      if (!applyFieldErrors(form, error)) {
        toast.error(t(isEdit ? "toast.updateError" : "toast.createError"));
      }
      return;
    }
    if (values.personalImpressionIsSpoiler) onSpoilerSaved();
    toast.success(t(isEdit ? "toast.updated" : "toast.created"));
    onClose();
  });

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) guard.requestClose();
        }}
        open={open}
      >
        <DialogContent
          className="flex max-h-9/10 flex-col overflow-hidden sm:max-w-lg"
          closeLabel={t("form.close")}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = firstFocusable([returnFocusRef.current]);
            if (trigger === null) {
              focusFallback();
              return;
            }
            trigger.focus();
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            setFocus("personalImpression");
          }}
        >
          <DialogHeader className="shrink-0 pr-8">
            <DialogTitle>{isEdit ? t("form.editTitle") : t("form.createTitle")}</DialogTitle>
            <DialogDescription>{t("form.description")}</DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              if (!canSubmit) {
                event.preventDefault();
                return;
              }
              void submit(event);
            }}
          >
            <div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-x-hidden overflow-y-auto px-1 py-0.5">
              <ImpressionContext bookTitle={appearance.book.title} character={character} />
              <CharacterImpressionFormFields
                control={control}
                errors={errors}
                register={register}
              />
            </div>
            <DialogFooter className="shrink-0">
              <Button
                disabled={isSubmitting}
                onClick={guard.requestClose}
                type="button"
                variant="secondary"
              >
                {t("form.cancel")}
              </Button>
              <Button disabled={!canSubmit} loading={isSubmitting} type="submit">
                {isEdit ? t("form.submitEdit") : t("form.submitCreate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog {...guard.discardDialog} />
    </>
  );
}

function ImpressionContext({
  bookTitle,
  character,
}: {
  bookTitle: string;
  character: CharacterDetailsView;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar size="lg">
        {character.avatar === null ? null : (
          <AvatarImage alt="" src={character.avatar.urls.thumb} />
        )}
        <AvatarFallback>{initials(character.name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="line-clamp-2 text-sm font-medium wrap-anywhere text-foreground">
          {character.name}
        </p>
        <p className="line-clamp-2 text-xs wrap-anywhere text-muted-foreground">{bookTitle}</p>
      </div>
    </div>
  );
}
