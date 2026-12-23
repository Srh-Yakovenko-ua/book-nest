"use client";

import type { BookCharacterView, CharacterDetailsView, MediaView, Nullable } from "@app/shared";
import type { FormEvent } from "react";
import type { Resolver } from "react-hook-form";

import { CHARACTER_INT4_MAX, CHARACTER_TEXT_MAX } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import type { EditConflictChoice } from "@/components/edit-conflict-row";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormBanner } from "@/components/form-banner";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SpoilerEditBoundaryDialog } from "@/components/spoiler-edit-boundary-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useBookPagesCount } from "@/features/books/api/use-book";
import { useStagedMedia } from "@/features/media";
import { type OwnSpeciesChange, useSpeciesLocale } from "@/features/species";
import { useCloseGuard, useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useLinkLeaveGuard } from "@/hooks/use-link-leave-guard";
import { useRouter } from "@/i18n/navigation";
import { bookPageCeiling } from "@/lib/book-page-ceiling";
import { entityAvailabilityOf } from "@/lib/content-state";

import type { CharacterConflictGroup } from "../model/character-edit-conflict";
import type {
  CharacterEditMessages,
  CharacterEditScope,
  CharacterEditValues,
} from "../model/character-edit-form";
import type { CharacterAliasesHandle } from "../model/use-character-alias-editor";
import type { CharacterImageUpload } from "./character-image-field";

import { useCharacterDetails } from "../api/use-character-details";
import { useCharacterOwnerEdit } from "../api/use-character-owner-edit";
import {
  isUnavailableContextError,
  resolveCharacterEditRequest,
} from "../model/character-details-context";
import { keepMyConflictValues, takeSavedConflictValues } from "../model/character-edit-conflict";
import {
  buildCharacterEditSchema,
  editShowsHiddenValues,
  isScopeDirty,
  maskedEditFields,
  toCharacterEditValues,
  withSpeciesChange,
} from "../model/character-edit-form";
import { mapLegacyCharacterEditHref } from "../model/character-legacy-routes";
import { getCharacterDetailsPath } from "../model/character-routes";
import { ALL_REVEAL_FIELD_KEYS } from "../model/character-spoiler";
import { useCharacterEditSubmission } from "../model/use-character-edit-submission";
import { CharacterAliasesSection } from "./character-aliases-section";
import { CharacterEditConflictNotice } from "./character-edit-conflict-notice";
import { CharacterEditPreview } from "./character-edit-preview";
import {
  BookCharacterDescriptionsSection,
  BookCharacterNarrativeSection,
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

type CharacterEditRequestProps = {
  characterId: string;
  request: Exclude<ReturnType<typeof resolveCharacterEditRequest>, { kind: "invalid-book" }>;
};

type CharacterEditTarget = { appearance: BookCharacterView; kind: "book" } | { kind: "global" };

type EditConsent = "granted" | "pending";

const SAVE_HINT_ID = "character-save-hint";

export function CharacterEditPage({ characterId }: CharacterEditPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [bookId] = useQueryState("bookId", parseAsString);
  const legacyHref = mapLegacyCharacterEditHref({ characterId, search: searchParams });
  const request = resolveCharacterEditRequest(bookId);
  useReleaseOrphanedHistorySentinel();

  useEffect(() => {
    if (legacyHref !== null) router.replace(legacyHref);
  }, [legacyHref, router]);

  if (legacyHref !== null) return <EditSkeleton />;

  if (request.kind === "invalid-book") {
    return <CharacterUnavailableContext characterId={characterId} headingLevel={2} />;
  }

  return (
    <CharacterEditBoundary
      characterId={characterId}
      key={`${characterId}:${request.kind === "book" ? request.bookId : "global"}`}
      request={request}
    />
  );
}

function CharacterEditBoundary({ characterId, request }: CharacterEditRequestProps) {
  const router = useRouter();
  const contextBookId = request.kind === "book" ? request.bookId : undefined;
  const masked = useCharacterDetails({ characterId, contextBookId });
  const [consent, setConsent] = useState<EditConsent>("pending");
  const confirmedRef = useRef(false);
  const returnHref =
    contextBookId === undefined
      ? getCharacterDetailsPath({ characterId })
      : getCharacterDetailsPath({ bookId: contextBookId, characterId, tab: "books" });

  if (masked.isPending) return <EditSkeleton />;

  if (masked.isLoadingError && !isUnavailableContextError(masked.error)) {
    return (
      <CharactersErrorState isRetrying={masked.isFetching} onRetry={() => void masked.refetch()} />
    );
  }

  if (contextBookId !== undefined && isUnavailableContextError(masked.error)) {
    return <CharacterUnavailableContext characterId={characterId} headingLevel={2} />;
  }

  const showsHiddenValues =
    masked.data === undefined ||
    editShowsHiddenValues({ bookId: contextBookId, character: masked.data });

  if (showsHiddenValues && consent === "pending") {
    return (
      <>
        <EditSkeleton />
        <SpoilerEditBoundaryDialog
          onCloseAutoFocus={(event) => event.preventDefault()}
          onConfirm={() => {
            confirmedRef.current = true;
            setConsent("granted");
          }}
          onOpenChange={(open) => {
            if (!open && !confirmedRef.current) router.push(returnHref);
          }}
          open
        />
      </>
    );
  }

  return <CharacterEditLoader characterId={characterId} request={request} />;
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
  const tForm = useTranslations("common.form");
  const router = useRouter();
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
  const [isImagePending, setImagePending] = useState(false);
  const aliasesRef = useRef<Nullable<CharacterAliasesHandle>>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const [takenGroups, setTakenGroups] = useState<readonly string[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>(() =>
    savedImageUrls([character.avatar, appearance?.portrait ?? null]),
  );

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
    resolver: scopeResolver({
      scope,
      validate: zodResolver(buildCharacterEditSchema(messages, pageCeiling)),
    }),
    shouldFocusError: false,
  });

  const {
    control,
    formState: { errors, submitCount },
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
  const { conflict, formError, hasLaterInput, isSaving, outcome, save, settleConflict } =
    useCharacterEditSubmission({
      baseline,
      bookId: contextBookId,
      characterId: character.id,
      form,
      locale,
      maskedFields,
    });
  const stagedMedia = useStagedMedia(outcome);
  const hasUnsavedChanges = isDirty || aliasDraftDirty;
  const saveHint = saveHintText();
  const avatarMediaId = useWatch({ control, name: "global.avatarMediaId" });
  const portraitMediaId = useWatch({ control, name: "book.portraitMediaId" });
  const avatarUrl = avatarMediaId === null ? null : (imageUrls[avatarMediaId] ?? null);
  const portraitUrl = portraitMediaId === null ? null : (imageUrls[portraitMediaId] ?? null);
  const previewImageUrl = portraitMediaId === null ? avatarUrl : portraitUrl;

  const returnHref =
    contextBookId === null
      ? getCharacterDetailsPath({ characterId: character.id })
      : getCharacterDetailsPath({ bookId: contextBookId, characterId: character.id, tab: "books" });

  function rememberUploadedImage(upload: CharacterImageUpload) {
    stagedMedia.stage(upload.mediaId);
    setImageUrls((previous) => ({ ...previous, [upload.mediaId]: upload.previewUrl }));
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
    isDirty: hasUnsavedChanges,
    isOpen: !leaving,
    isPending: isSaving || isImagePending,
    isUnresolved: outcome.isUnresolved,
    onClose: () => setLeaving(true),
    onLeave: () => router.push(returnHref),
  });

  useLinkLeaveGuard({
    isGuarding:
      !leaving && (hasUnsavedChanges || isSaving || isImagePending || outcome.isUnresolved),
    onLeaveAttempt: ({ href, locale: linkLocale }) =>
      guard.requestExit(() => router.push(href, { locale: linkLocale })),
  });

  useInvalidFieldFocus({ attempt: submitCount, containerRef: fieldsRef, isBusy: isSaving });

  function saveHintText(): Nullable<string> {
    if (isSaving || leaving) return null;
    if (isImagePending) return tForm("waitForUpload");
    return hasUnsavedChanges ? null : tForm("noChanges");
  }

  function saveValues(values: CharacterEditValues) {
    void save({
      onSaved: ({ hasLaterInput: keepsEditing }) => {
        stagedMedia.keep(
          scope === "global" ? values.global.avatarMediaId : values.book.portraitMediaId,
        );
        setBaseline((previous) => ({ ...previous, [scope]: values[scope] }));
        aliasesRef.current?.expireUndo(scope);
        if (!keepsEditing && aliasesRef.current?.revealDirtyDraft() !== true) guard.close();
      },
      values,
    });
  }

  function resolveConflict({
    choice,
    group,
  }: {
    choice: EditConflictChoice;
    group: CharacterConflictGroup;
  }) {
    if (conflict === null) return;
    const replacesAliases = choice === "current" && group.includes("aliases");
    if (replacesAliases && aliasesRef.current?.revealDirtyDraft() === true) return;
    const { character: saved, fresh } = conflict;
    const draft = getValues();
    const next =
      choice === "mine"
        ? keepMyConflictValues({ baseline, current: draft, fresh, group, scope })
        : takeSavedConflictValues({ fresh, group, scope, target: draft });
    if (scope === "global") setValue("global", next.global, { shouldValidate: true });
    else setValue("book", next.book, { shouldValidate: true });
    setBaseline((previous) => takeSavedConflictValues({ fresh, group, scope, target: previous }));
    setImageUrls((previous) => ({
      ...previous,
      ...savedImageUrls([
        saved.avatar,
        saved.appearances.find((entry) => entry.bookId === contextBookId)?.portrait ?? null,
      ]),
    }));
    if (choice === "current") setTakenGroups((taken) => [...taken, ...group]);
    aliasesRef.current?.expireUndo(scope);
    if (conflict.groups.length === 1) fieldsRef.current?.focus();
    settleConflict(group);
  }

  function timesTaken(payloadKey: string): number {
    return takenGroups.filter((taken) => taken === payloadKey).length;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    if (isSaving || isImagePending || aliasesRef.current?.revealDirtyDraft() === true) {
      event.preventDefault();
      return;
    }
    void handleSubmit(saveValues)(event);
  }

  return (
    <form
      aria-busy={isSaving}
      className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-28 sm:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      noValidate
      onSubmit={submit}
    >
      <fieldset className="contents" disabled={isSaving} role="presentation">
        <div className="contents lg:sticky lg:top-[calc(var(--shell-header-height)+theme(spacing.4))] lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-6">
          <div className="motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2">
            <CharacterPortraitPanel
              avatarUrl={avatarUrl}
              control={control}
              isImagePending={isImagePending}
              key={timesTaken(scope === "global" ? "avatarMediaId" : "portraitMediaId")}
              maskedFields={maskedFields}
              onImagePendingChange={setImagePending}
              onImageUpload={rememberUploadedImage}
              portraitUrl={portraitUrl}
              scope={scope}
            />
          </div>

          <div className="order-last motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2 lg:order-none">
            <CharacterEditPreview control={control} imageUrl={previewImageUrl} />
          </div>
        </div>

        <div
          className="flex min-w-0 flex-col gap-6 outline-none motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2 lg:col-start-1 lg:row-start-1"
          ref={fieldsRef}
          tabIndex={-1}
        >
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
            <BookCharacterDescriptionsSection
              control={control}
              errors={errors}
              register={register}
            />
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
            key={timesTaken("aliases")}
            onDraftDirtyChange={setAliasDraftDirty}
            ref={aliasesRef}
            saving={isSaving}
            scope={scope}
            setValue={setValue}
          />

          {conflict === null ? null : (
            <CharacterEditConflictNotice
              current={currentValues}
              fresh={conflict.fresh}
              groups={conflict.groups}
              onResolve={resolveConflict}
              recordHref={returnHref}
              scope={scope}
            />
          )}
          {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
          {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
          <UnknownOutcomeNotice state={outcome.notice} />

          <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center gap-3 bg-background/80 px-5 pt-3 safe-bottom backdrop-blur-xl backdrop-saturate-150 sm:sticky sm:inset-x-auto sm:z-10 sm:-mx-1 sm:justify-end sm:rounded-t-xl sm:px-4 sm:py-3">
            {saveHint === null ? null : (
              <p
                className="w-full text-xs text-muted-foreground sm:mr-auto sm:w-auto"
                id={SAVE_HINT_ID}
              >
                {saveHint}
              </p>
            )}
            <Button
              className="h-11 flex-1 sm:h-10 sm:flex-none"
              disabled={isSaving || isImagePending}
              onClick={guard.requestClose}
              type="button"
              variant="secondary"
            >
              {t("cancel")}
            </Button>
            <Button
              aria-describedby={saveHint === null ? undefined : SAVE_HINT_ID}
              className="h-11 flex-1 sm:h-10 sm:flex-none"
              disabled={
                isSaving ||
                isImagePending ||
                !hasUnsavedChanges ||
                outcome.isUnresolved ||
                conflict !== null
              }
              loading={isSaving}
              type="submit"
            >
              <UiIcon name="check" size={16} />
              {tForm("save")}
            </Button>
          </div>
        </div>
      </fieldset>

      <DiscardChangesDialog {...guard.discardDialog} />
    </form>
  );
}

function CharacterEditLoader({ characterId, request }: CharacterEditRequestProps) {
  const [isOpened, setOpened] = useState(false);
  const bookEdit = useCharacterDetails({
    characterId,
    enabled: request.kind === "book",
    refetchOnMount: "always",
    revealFieldIds: ALL_REVEAL_FIELD_KEYS,
    ...(request.kind === "book" ? { contextBookId: request.bookId } : {}),
  });
  const ownerEdit = useCharacterOwnerEdit({ characterId, enabled: request.kind === "global" });
  const details = request.kind === "global" ? ownerEdit : bookEdit;

  if (!isOpened && details.isSuccess && details.isFetchedAfterMount) setOpened(true);

  if (details.isPending) return <EditSkeleton />;

  if (request.kind === "book" && isUnavailableContextError(details.error)) {
    return <CharacterUnavailableContext characterId={characterId} headingLevel={2} />;
  }

  const availability = entityAvailabilityOf({ error: details.error, id: characterId });

  if (availability !== "available") {
    return <CharacterUnavailableState availability={availability} headingLevel={2} />;
  }

  if (details.isLoadingError || (!isOpened && details.isError)) {
    return (
      <CharactersErrorState
        isRetrying={details.isFetching}
        onRetry={() => void details.refetch()}
      />
    );
  }

  if (!isOpened) return <EditSkeleton />;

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

function savedImageUrls(images: readonly Nullable<MediaView>[]): Record<string, string> {
  return Object.fromEntries(
    images.flatMap((image) => (image === null ? [] : [[image.id, image.urls.card]])),
  );
}

function scopeResolver({
  scope,
  validate,
}: {
  scope: CharacterEditScope;
  validate: Resolver<CharacterEditValues>;
}): Resolver<CharacterEditValues> {
  return async (values, context, options) => {
    const result = await validate(values, context, options);
    const blocksOnlyOtherScope =
      Object.keys(result.errors).length > 0 && result.errors[scope] === undefined;
    return blocksOnlyOtherScope ? { errors: {}, values } : result;
  };
}
