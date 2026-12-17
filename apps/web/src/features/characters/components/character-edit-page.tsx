"use client";

import type { BookCharacterView, CharacterDetailsView, MediaView, Nullable } from "@app/shared";
import type { FormEvent } from "react";

import { CHARACTER_INT4_MAX, CHARACTER_TEXT_MAX } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBookPagesCount } from "@/features/books/api/use-book";
import { type OwnSpeciesChange, useSpeciesLocale } from "@/features/species";
import { useCloseGuard, useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";
import { type LinkDestination, useLinkLeaveGuard } from "@/hooks/use-link-leave-guard";
import { useRouter } from "@/i18n/navigation";
import { applyFieldErrors } from "@/lib/api-errors";
import { bookPageCeiling } from "@/lib/book-page-ceiling";
import { entityAvailabilityOf } from "@/lib/content-state";

import type {
  CharacterEditMessages,
  CharacterEditScope,
  CharacterEditValues,
} from "../model/character-edit-form";
import type { CharacterAliasesHandle } from "../model/use-character-alias-editor";
import type { CharacterImageUpload } from "./character-image-field";

import { useCharacterDetails } from "../api/use-character-details";
import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { useUpdateCharacter } from "../api/use-update-character";
import {
  isUnavailableContextError,
  resolveCharacterEditRequest,
} from "../model/character-details-context";
import {
  buildCharacterEditSchema,
  isScopeDirty,
  maskedEditFields,
  toBookPatch,
  toCharacterEditValues,
  toGlobalUpdate,
  withSpeciesChange,
} from "../model/character-edit-form";
import { mapLegacyCharacterEditHref } from "../model/character-legacy-routes";
import { getCharacterDetailsPath } from "../model/character-routes";
import { ALL_REVEAL_FIELD_KEYS } from "../model/character-spoiler";
import { CharacterAliasesSection } from "./character-aliases-section";
import { CharacterEditPreview } from "./character-edit-preview";
import {
  BookCharacterDescriptionsSection,
  BookCharacterNarrativeSection,
  BookCharacterSpoilerSection,
  CharacterAttitudeSection,
  CharacterBasicsSection,
} from "./character-edit-sections";
import { CharacterPortraitPanel } from "./character-portrait-panel";
import { CharacterScopeBadge } from "./character-scope-badge";
import { CharacterUnavailableContext } from "./character-unavailable-context";
import { CharacterUnavailableState } from "./character-unavailable-state";
import { CharactersErrorState } from "./characters-error-state";

type CharacterEditPageProps = {
  characterId: string;
};

type CharacterEditTarget = { appearance: BookCharacterView; kind: "book" } | { kind: "global" };

export function CharacterEditPage({ characterId }: CharacterEditPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [bookId] = useQueryState("bookId", parseAsString);
  const legacyHref = mapLegacyCharacterEditHref({ characterId, search: searchParams });
  const request = resolveCharacterEditRequest(bookId);
  const details = useCharacterDetails({
    characterId,
    enabled: request.kind !== "invalid-book",
    revealFieldIds: ALL_REVEAL_FIELD_KEYS,
    ...(request.kind === "book" ? { contextBookId: request.bookId } : {}),
  });
  useReleaseOrphanedHistorySentinel();

  useEffect(() => {
    if (legacyHref !== null) router.replace(legacyHref);
  }, [legacyHref, router]);

  if (legacyHref !== null) return <EditSkeleton />;

  if (request.kind === "invalid-book") {
    return <CharacterUnavailableContext characterId={characterId} headingLevel={2} />;
  }

  if (details.isPending) return <EditSkeleton />;

  if (request.kind === "book" && isUnavailableContextError(details.error)) {
    return <CharacterUnavailableContext characterId={characterId} headingLevel={2} />;
  }

  const availability = entityAvailabilityOf({ error: details.error, id: characterId });

  if (availability !== "available") {
    return <CharacterUnavailableState availability={availability} headingLevel={2} />;
  }

  if (details.isLoadingError) {
    return (
      <CharactersErrorState
        isRetrying={details.isFetching}
        onRetry={() => void details.refetch()}
      />
    );
  }

  const appearance =
    request.kind === "book"
      ? details.data.appearances.find((entry) => entry.bookId === request.bookId)
      : undefined;

  if (request.kind === "book" && appearance === undefined) {
    return <CharacterUnavailableContext characterId={characterId} headingLevel={2} />;
  }

  const target: CharacterEditTarget =
    appearance === undefined ? { kind: "global" } : { appearance, kind: "book" };

  return (
    <div className="flex flex-col gap-6">
      <RefetchErrorBanner
        state={
          details.isRefetchError
            ? { isRetrying: details.isRefetching, onRetry: () => void details.refetch() }
            : null
        }
      />
      <CharacterEditForm
        character={details.data}
        key={`${characterId}:${appearance?.bookId ?? "global"}`}
        target={target}
      />
    </div>
  );
}

function CharacterEditForm({
  character,
  target,
}: {
  character: CharacterDetailsView;
  target: CharacterEditTarget;
}) {
  const t = useTranslations("characters.edit");
  const tAliases = useTranslations("characters.aliases");
  const tErrors = useTranslations("characters.form.errors");
  const tToast = useTranslations("characters.toast");
  const tDiscardChanges = useTranslations("common.discardChanges");
  const router = useRouter();
  const updateCharacter = useUpdateCharacter();
  const updateBookCharacter = useUpdateBookCharacter();
  const scope: CharacterEditScope = target.kind;
  const appearance = target.kind === "book" ? target.appearance : undefined;
  const contextBookId = appearance?.bookId ?? null;

  const locale = useSpeciesLocale();
  const initialValues = toCharacterEditValues({
    bookId: contextBookId ?? undefined,
    character,
    locale,
  });
  const [baseline, setBaseline] = useState<CharacterEditValues>(initialValues);
  const [aliasDraftDirty, setAliasDraftDirty] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [linkDestination, setLinkDestination] = useState<Nullable<LinkDestination>>(null);
  const aliasesRef = useRef<Nullable<CharacterAliasesHandle>>(null);
  const [uploadedImageUrls, setUploadedImageUrls] = useState<Record<string, string>>({});

  const pagesCount = useBookPagesCount(contextBookId);
  const pageCeiling = bookPageCeiling({ pagesCount, technicalMax: CHARACTER_INT4_MAX });
  const messages: CharacterEditMessages = {
    aliasDuplicate: tAliases("errorDuplicate"),
    aliasReservedBook: tAliases("errorSameAsDisplayName"),
    aliasReservedGlobal: tAliases("errorSameAsName"),
    customGenderRequired: tErrors("customGenderRequired"),
    firstAppearancePageExceedsBook: t("firstAppearancePageExceedsBook", { max: pageCeiling.max }),
    firstAppearancePageInvalid: t("firstAppearancePageInvalid"),
    nameRequired: tErrors("nameRequired"),
    nameTooLong: tErrors("nameTooLong", { max: CHARACTER_TEXT_MAX.name }),
    textTooLong: (max) => tErrors("textTooLong", { max }),
  };

  const form = useForm<CharacterEditValues>({
    defaultValues: initialValues,
    mode: "onTouched",
    resolver: (values, context, options) =>
      zodResolver(buildCharacterEditSchema(messages, pageCeiling))(values, context, options),
  });

  const {
    control,
    formState: { errors },
    getFieldState,
    getValues,
    handleSubmit,
    register,
    setFocus,
    setValue,
    trigger,
  } = form;

  useEffect(() => {
    if (
      !getFieldState("book.firstAppearancePage").isTouched &&
      getValues("book.firstAppearancePage") === null
    ) {
      return;
    }
    void trigger("book.firstAppearancePage");
  }, [getFieldState, getValues, pageCeiling.max, trigger]);

  const current = useWatch({ control });
  const currentValues = current as CharacterEditValues;
  const maskedFields = maskedEditFields({ appearance, character });
  const isDirty = isScopeDirty({ baseline, current: currentValues, maskedFields, scope });
  const isSaving = updateCharacter.isPending || updateBookCharacter.isPending;
  const hasUnsavedChanges = isDirty || aliasDraftDirty;
  const avatarMediaId = useWatch({ control, name: "global.avatarMediaId" });
  const portraitMediaId = useWatch({ control, name: "book.portraitMediaId" });
  const avatarUrl = resolveImageUrl({
    mediaId: avatarMediaId,
    saved: character.avatar,
    uploadedUrls: uploadedImageUrls,
  });
  const portraitUrl = resolveImageUrl({
    mediaId: portraitMediaId,
    saved: appearance?.portrait ?? null,
    uploadedUrls: uploadedImageUrls,
  });
  const previewImageUrl = portraitMediaId === null ? avatarUrl : portraitUrl;

  const returnHref =
    contextBookId === null
      ? getCharacterDetailsPath({ characterId: character.id })
      : getCharacterDetailsPath({ bookId: contextBookId, characterId: character.id, tab: "books" });

  function rememberUploadedImage(upload: CharacterImageUpload) {
    setUploadedImageUrls((previous) => ({ ...previous, [upload.mediaId]: upload.previewUrl }));
  }

  function applySpeciesChange(change: OwnSpeciesChange) {
    const next = withSpeciesChange(getValues(), change);
    setValue("global.species", next.global.species);
    setValue("book.speciesOverride", next.book.speciesOverride);
    setValue("book.speciesOverrideIsSpoiler", next.book.speciesOverrideIsSpoiler);
    setBaseline((previous) => withSpeciesChange(previous, change));
  }

  const guard = useCloseGuard({
    focusFallback: () => setFocus(scope === "global" ? "global.name" : "book.description"),
    guardHistory: true,
    isDirty: hasUnsavedChanges,
    isOpen: !leaving,
    isPending: isSaving,
    onClose: () => setLeaving(true),
    onLeave: () => {
      if (linkDestination === null) {
        router.push(returnHref);
        return;
      }
      router.push(linkDestination.href, { locale: linkDestination.locale });
    },
  });

  useLinkLeaveGuard({
    isGuarding: hasUnsavedChanges && !isSaving && !leaving,
    onLeaveAttempt: (destination) => {
      setLinkDestination(destination);
      guard.requestClose();
    },
  });

  async function saveScope(values: CharacterEditValues) {
    if (contextBookId === null) {
      await updateCharacter.mutateAsync({
        characterId: character.id,
        input: toGlobalUpdate(values.global, maskedFields),
      });
      setBaseline((previous) => ({ ...previous, global: values.global }));
    } else {
      await updateBookCharacter.mutateAsync({
        bookId: contextBookId,
        characterId: character.id,
        input: toBookPatch({ baseline: baseline.book, current: values.book, maskedFields }),
      });
      setBaseline((previous) => ({ ...previous, book: values.book }));
    }
    aliasesRef.current?.expireUndo(scope);
  }

  async function save(values: CharacterEditValues) {
    try {
      if (isDirty) await saveScope(values);
      toast.success(tToast("updated"));
      guard.close();
    } catch (error) {
      if (!applyFieldErrors(form, error)) toast.error(tErrors("generic"));
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    if (aliasesRef.current?.revealDirtyDraft() === true) {
      event.preventDefault();
      return;
    }
    void handleSubmit(save)(event);
  }

  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-24 sm:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      noValidate
      onSubmit={submit}
    >
      <div className="contents lg:sticky lg:top-[calc(var(--shell-header-height)+theme(spacing.4))] lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-6">
        <div className="motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2">
          <CharacterPortraitPanel
            avatarUrl={avatarUrl}
            control={control}
            maskedFields={maskedFields}
            onImageUpload={rememberUploadedImage}
            portraitUrl={portraitUrl}
            scope={scope}
          />
        </div>

        <div className="order-last motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2 lg:order-none">
          <CharacterEditPreview control={control} imageUrl={previewImageUrl} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2 lg:col-start-1 lg:row-start-1">
        <CharacterEditScopeHeading
          bookTitle={appearance?.book.title ?? null}
          characterName={character.name}
        />

        <CharacterBasicsSection
          control={control}
          errors={errors}
          maskedFields={maskedFields}
          onSpeciesChange={applySpeciesChange}
          register={register}
          scope={scope}
        />

        {contextBookId === null ? null : (
          <BookCharacterDescriptionsSection control={control} errors={errors} register={register} />
        )}

        {contextBookId === null ? null : (
          <BookCharacterNarrativeSection
            bookId={contextBookId}
            control={control}
            errors={errors}
            maskedFields={maskedFields}
            pageMax={pageCeiling.max}
            register={register}
          />
        )}

        <CharacterAttitudeSection control={control} scope={scope} />

        <CharacterAliasesSection
          control={control}
          errors={errors}
          getValues={getValues}
          onDraftDirtyChange={setAliasDraftDirty}
          ref={aliasesRef}
          saving={isSaving}
          scope={scope}
          setValue={setValue}
        />

        {contextBookId === null ? null : <BookCharacterSpoilerSection control={control} />}

        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 bg-background/80 px-5 pt-3 safe-bottom backdrop-blur-xl backdrop-saturate-150 sm:sticky sm:inset-x-auto sm:z-10 sm:-mx-1 sm:justify-end sm:rounded-t-xl sm:px-4 sm:py-3">
          <Button
            className="h-11 flex-1 sm:h-10 sm:flex-none"
            disabled={isSaving}
            onClick={guard.requestClose}
            type="button"
            variant="secondary"
          >
            {t("cancel")}
          </Button>
          <Button
            className="h-11 flex-1 sm:h-10 sm:flex-none"
            disabled={isSaving || !hasUnsavedChanges}
            loading={isSaving}
            type="submit"
          >
            <UiIcon name="check" size={16} />
            {t("save")}
          </Button>
        </div>
      </div>

      <DiscardChangesDialog
        cancelLabel={tDiscardChanges("cancel")}
        confirmLabel={tDiscardChanges("confirm")}
        description={t("discardDescription")}
        title={t("discardTitle")}
        {...guard.discardDialog}
        onOpenChange={(open) => {
          guard.discardDialog.onOpenChange(open);
          if (!open) setLinkDestination(null);
        }}
      />
    </form>
  );
}

function CharacterEditScopeHeading({
  bookTitle,
  characterName,
}: {
  bookTitle: Nullable<string>;
  characterName: string;
}) {
  const t = useTranslations("characters.edit");

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="min-w-0 font-heading text-xl leading-tight font-semibold wrap-anywhere text-ink">
          {bookTitle === null
            ? t("scopeHeading.global", { name: characterName })
            : t("scopeHeading.book", { name: characterName, title: bookTitle })}
        </h2>
        <CharacterScopeBadge scope={bookTitle === null ? "global" : "book"} />
      </div>
      <p className="text-sm text-muted-foreground">
        {bookTitle === null ? t("scopeHint.global") : t("scopeHint.book")}
      </p>
    </div>
  );
}

function EditSkeleton() {
  const t = useTranslations("common");

  return (
    <output
      aria-busy="true"
      aria-label={t("loading")}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
    >
      <div className="flex flex-col gap-6">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </output>
  );
}

function resolveImageUrl({
  mediaId,
  saved,
  uploadedUrls,
}: {
  mediaId: Nullable<string>;
  saved: Nullable<MediaView>;
  uploadedUrls: Record<string, string>;
}): Nullable<string> {
  if (mediaId === null) return null;
  if (saved?.id === mediaId) return saved.urls.card;
  return uploadedUrls[mediaId] ?? null;
}
