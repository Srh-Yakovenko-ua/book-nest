"use client";

import type {
  BookFormat,
  BookView,
  EditBookGuardKey,
  MediaView,
  Nullable,
  OwnershipStatus,
  PublisherDuplicateCandidate,
  ReadingLossField,
  ReadingStatus,
  TagColor,
} from "@app/shared";

import {
  BOOK_DEDICATION_MAX,
  BOOK_DESCRIPTION_MAX,
  BOOK_SERIES_ERROR_CODES,
  BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
  BOOK_TAGS_MAX,
  EDIT_BOOK_GUARD_KEYS,
  PUBLISHER_NAME_ERROR_CODES,
  TAG_COLOR_DEFAULT,
  TAG_ERROR_CODES,
} from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  Controller,
  type DefaultValues,
  type FieldErrors,
  useForm,
  useWatch,
} from "react-hook-form";
import { toast } from "sonner";

import type { EditConflictChoice } from "@/components/edit-conflict-row";
import type { LoanContactSelection } from "@/features/loans";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormBanner } from "@/components/form-banner";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useAuthStore } from "@/features/auth";
import { useGenres } from "@/features/genres";
import {
  type ImageUploadError,
  imageUploadErrorOf,
  useStagedMedia,
  useUploadMedia,
} from "@/features/media";
import { seriesKeys } from "@/features/series/api/series-keys";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { useRouter } from "@/i18n/navigation";
import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { emptyToNull } from "@/lib/empty-to-null";
import { focusOnMount } from "@/lib/focus-on-mount";
import { ApiError, type FieldError as ApiFieldError } from "@/lib/http-client";
import {
  captureFeedbackSession,
  type FeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
} from "@/lib/recovery-feedback";

import type { BookCreateOwnershipStatus } from "../model/book-create-href";
import type { BookFormMode } from "../model/book-form-mode";

import { bookKeys } from "../api/book-keys";
import { useReadFreshBook } from "../api/use-book";
import { useCheckCreatedBook, useCreateBook } from "../api/use-create-book";
import {
  isReliableMatch,
  PUBLISHER_LOOKUP,
  publisherDuplicateCandidatesQueryOptions,
} from "../api/use-publisher-duplicate-candidates";
import { useReadFreshSeries } from "../api/use-read-fresh-series";
import { useSearchedTagColors } from "../api/use-tags-search";
import { useBookEditSync, useUpdateBook } from "../api/use-update-book";
import { useBookFormExit } from "../hooks/use-book-form-exit";
import { useBookFormValidation } from "../hooks/use-book-form-validation";
import { type BookEditConflict, bookEditConflictKeys } from "../model/book-edit-conflict";
import {
  BOOK_EDIT_FIELDS,
  type BookEditBaseline,
  bookEditBaseline,
  type BookEditValues,
  buildBookEditPatch,
  type EditableBook,
  type GuardedBookEdit,
  listChangedGuardKeys,
  pickEditGroups,
} from "../model/book-edit-patch";
import {
  adoptSavedEdit,
  type BookEditSession,
  openBookEditSession,
  rebaseBookEditSession,
  renewSavedGuards,
  resolveBookEditConflict,
} from "../model/book-edit-session";
import { listChangedBookGroups, type UploadedCover } from "../model/book-form-changes";
import {
  bookFormDraftKey,
  clearBookFormDraft,
  readBookFormDraft,
  writeBookFormDraft,
} from "../model/book-form-draft";
import {
  bookErrorFieldOf,
  firstErrorMessage,
  hasErrorWithoutField,
} from "../model/book-form-error-fields";
import {
  FORMAT_OPTIONS,
  ownershipBlockHasData,
  ownershipUsesLoan,
  pruneStatusPayload,
  readingProgressLoss,
  shipmentHasData,
} from "../model/book-status-fields";
import { bookViewToFormState } from "../model/book-view-to-form";
import { coverPreviewSrc, type CoverState } from "../model/cover-state";
import {
  type AuthorSelection,
  authorSelectionToReference,
  type BookFormInitialSeries,
  createBookFormDefaults,
  type CreateBookFormOutput,
  type CreateBookFormValues,
  type PublisherSelection,
  type SeriesPartNumberConflict,
  type SeriesSelection,
} from "../model/create-book-form";
import { buildQueuePriorityPayload } from "../model/queue-priority";
import { readingLossesToConfirm, unconfirmedReadingLosses } from "../model/reading-loss-conflict";
import { BASIC_INFO_FIELDS } from "../model/section-completeness";
import {
  resolveSeriesGenresSuggestion,
  type SeriesGenresHint,
  type SeriesGenresSource,
} from "../model/series-genres-suggestion";
import {
  resolveSeriesPublisherSuggestion,
  type SeriesPublisherSuggestion,
} from "../model/series-publisher-suggestion";
import {
  areAuthorsDerivedFromSeries,
  type ExistingSeriesSelection,
  hasSeriesAuthorsConflict,
  toExistingSeriesSelection,
} from "../model/series-selection";
import { AuthorsField, useAuthorsFieldFocus } from "./authors-field";
import { BookEditConflictNotice } from "./book-edit-conflict-notice";
import { BookPreview } from "./book-preview";
import { BookTypeSection } from "./book-type-section";
import { ClassificationSection } from "./classification-section";
import { CoverField } from "./cover-field";
import { CreatedBookCheck } from "./created-book-check";
import { EditionDetailsSection } from "./edition-details-section";
import { FormSection } from "./form-section";
import { FormatSection } from "./format-section";
import { LibraryOrganizationSection } from "./library-organization-section";
import { OwnershipStatusSection } from "./ownership-status-section";
import { focusPublisherInput, PublisherAutocomplete } from "./publisher-autocomplete";
import { ReadingStatusSection } from "./reading-status-section";
import { SeriesAuthorsConflictDialog } from "./series-authors-conflict-dialog";
import { useSectionCompletion } from "./use-section-completion";

type BookFormProps =
  | { book: EditableBook; mode: "edit" }
  | {
      initialOwnershipStatus?: BookCreateOwnershipStatus;
      initialPublisher?: PublisherSelection;
      initialSeries?: BookFormInitialSeries;
      mode: "create";
    };

type EditAdoption = {
  fields: (keyof CreateBookFormValues)[];
  values: Record<string, unknown>;
};

type EditSubmission = {
  baseline: BookEditBaseline;
  dedicationEntered: boolean;
  submitted: CreateBookFormOutput;
};

type PendingDiscard = {
  apply: () => void;
  description: string;
  title: string;
};

type PublisherSubmitGate =
  { kind: "blocked" } | { kind: "ready" } | { kind: "resolved"; publisherId: string };

type SavedEdit = Omit<UpdateSubmission, "dedicationEntered"> & { saved: EditableBook };

type UpdateSubmission = {
  dedicationEntered: boolean;
  payload: GuardedBookEdit;
  submitted: CreateBookFormOutput;
};

const AUTHORS_FIELD = {
  errorId: "book-author-error",
  hintId: "book-author-hint",
} as const;

const CLEARED_OWNERSHIP = { deliveryInfo: {}, loanInfo: {}, purchaseInfo: {} };

const KEPT_FORM_STATE = {
  keepErrors: true,
  keepIsSubmitted: true,
  keepSubmitCount: true,
  keepTouched: true,
} as const;

const LOAN_PERSON_FIELD_PATHS = ["loanInfo.loanContactId", "loanInfo.personName"] as const;

const PUBLISHER_FIELD = {
  errorId: "book-publisher-error",
  hintId: "book-publisher-hint",
} as const;

const SAVE_HINT_ID = "book-save-hint";

export function BookForm(props: BookFormProps) {
  const t = useTranslations("books");
  const tDedications = useTranslations("dedications");
  const tDiscardChanges = useTranslations("common.discardChanges");
  const tForm = useTranslations("common.form");
  const format = useFormatter();
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusDedication = searchParams.get("focus") === "dedication";
  const fromDedications = searchParams.get("from") === "dedications";
  const mode: BookFormMode = props.mode;

  const editedBook = props.mode === "edit" ? props.book : null;
  const bookId = editedBook?.id ?? null;
  const initial = props.mode === "edit" ? bookViewToFormState(props.book) : null;
  const initialSeries = props.mode === "create" ? (props.initialSeries ?? null) : null;
  const initialPublisher = props.mode === "create" ? (props.initialPublisher ?? null) : null;
  const initialOwnershipStatus: OwnershipStatus =
    props.mode === "create"
      ? (props.initialOwnershipStatus ?? createBookFormDefaults.ownershipStatus)
      : createBookFormDefaults.ownershipStatus;

  const locale = useLocale();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const draftKey = bookFormDraftKey({ bookId, userId });
  const [restoredDraft] = useState(() => readBookFormDraft({ locale, storageKey: draftKey }));
  const [openedEdit] = useState(() =>
    editedBook === null ? null : openBookEditSession({ book: editedBook, draft: restoredDraft }),
  );
  const [editSession, setEditSession] = useState<Nullable<BookEditSession>>(
    openedEdit?.session ?? null,
  );
  const [adoption, setAdoption] = useState<Nullable<EditAdoption>>(null);
  const isSaved = editSession?.isSaved ?? false;

  const publisherOwnedByUser = restoredDraft?.publisherEdited ?? initialPublisher !== null;
  const initialPublisherSuggestion = resolveSeriesPublisherSuggestion({
    isPublisherEdited: publisherOwnedByUser,
    publisherSelection:
      openedEdit === null
        ? (restoredDraft?.publisherSelection ?? null)
        : openedEdit.selections.publisherSelection,
    seriesSelection: initialSeries?.selection ?? null,
  });

  const initialGenresSuggestion = resolveSeriesGenresSuggestion(initialSeries?.selection ?? null);
  const prefilledSeriesGenres =
    initialGenresSuggestion.kind === "apply" ? initialGenresSuggestion.genres : [];
  const initialSeriesGenresHint: null | SeriesGenresHint =
    initialSeries !== null &&
    initialGenresSuggestion.kind === "apply" &&
    restoredDraft?.values.genres === undefined
      ? { seriesName: initialSeries.selection.name, source: initialGenresSuggestion.source }
      : null;

  const createBaseDefaults = {
    ...createBookFormDefaults,
    ownershipStatus: initialOwnershipStatus,
  } satisfies Partial<CreateBookFormValues>;
  const createSeriesDefaults = initialSeries
    ? ({
        ...createBaseDefaults,
        authors: initialSeries.selection.authors.map(authorSelectionToReference),
        bookType: "series_part",
        genres: prefilledSeriesGenres,
        partNumber: initialSeries.partNumber,
        seriesId: initialSeries.selection.id,
      } satisfies Partial<CreateBookFormValues>)
    : createBaseDefaults;
  const defaultPublisherId =
    initialPublisher?.kind === "catalog"
      ? initialPublisher.id
      : initialPublisherSuggestion.kind === "apply"
        ? initialPublisherSuggestion.publisher.id
        : undefined;
  const createDefaults =
    defaultPublisherId === undefined
      ? createSeriesDefaults
      : ({
          ...createSeriesDefaults,
          publisherId: defaultPublisherId,
        } satisfies Partial<CreateBookFormValues>);

  const [createBaseline] = useState<BookEditValues>(() => createDefaults);
  const mountedRef = useMountedRef();
  const createBook = useCreateBook();
  const createdBookCheck = useCheckCreatedBook();
  const [unconfirmedTitle, setUnconfirmedTitle] = useState<Nullable<string>>(null);
  const readFreshBook = useReadFreshBook();
  const readFreshSeries = useReadFreshSeries();
  const outcome = useSubmissionOutcome();
  const preparingRef = useRef(false);
  const [isPreparing, setPreparing] = useState(false);
  const [isRenewingGuards, setRenewingGuards] = useState(false);
  const [isImagePending, setImagePending] = useState(false);
  const [isChildDialogOpen, setChildDialogOpen] = useState(false);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [lateErrorCount, setLateErrorCount] = useState(0);
  const inputOutsideFormRef = useRef(0);
  const typedPublisherRef = useRef("");
  const isRepeatUnsafe = outcome.isChecking || unconfirmedTitle !== null;
  const updateBook = useUpdateBook(bookId ?? "");
  const syncBookEdit = useBookEditSync();
  const uploadMedia = useUploadMedia();
  const stagedMedia = useStagedMedia(outcome);
  const genres = useGenres();
  const isPending = isPreparing || outcome.isBusy;

  const initialCover = initial?.cover ?? null;

  const [authorSelections, setAuthorSelections] = useState<AuthorSelection[]>(
    openedEdit?.selections.authorSelections ??
      restoredDraft?.authorSelections ??
      initialSeries?.selection.authors ??
      [],
  );
  const authorsFocus = useAuthorsFieldFocus();
  const initialPublisherSelection: null | PublisherSelection =
    openedEdit === null
      ? (restoredDraft?.publisherSelection ??
        initialPublisher ??
        (initialPublisherSuggestion.kind === "apply" ? initialPublisherSuggestion.publisher : null))
      : openedEdit.selections.publisherSelection;
  const [publisherSelection, setPublisherSelection] = useState<null | PublisherSelection>(
    initialPublisherSelection,
  );
  const [publisherQuery, setPublisherQuery] = useState(
    openedEdit?.selections.publisherQuery ??
      initialPublisherSelection?.name ??
      restoredDraft?.publisherQuery ??
      "",
  );
  const [publisherSuggestion, setPublisherSuggestion] = useState<SeriesPublisherSuggestion>(
    initialPublisherSuggestion,
  );
  const [publisherEdited, setPublisherEdited] = useState(publisherOwnedByUser);
  const [seriesSelection, setSeriesSelection] = useState<null | SeriesSelection>(
    openedEdit === null
      ? (restoredDraft?.seriesSelection ?? initialSeries?.selection ?? null)
      : openedEdit.selections.seriesSelection,
  );
  const [loanContactSelection, setLoanContactSelection] = useState<LoanContactSelection | null>(
    openedEdit === null
      ? (restoredDraft?.loanContactSelection ?? null)
      : openedEdit.selections.loanContactSelection,
  );
  const [coverState, setCoverState] = useState<CoverState>(savedCoverState(initialCover));
  const [coverError, setCoverError] = useState<Nullable<ImageUploadError>>(null);
  const [pendingDiscard, setPendingDiscard] = useState<null | PendingDiscard>(null);
  const [uploadedCover, setUploadedCover] = useState<Nullable<UploadedCover>>(null);
  const [seriesConflict, setSeriesConflict] = useState<null | SeriesPartNumberConflict>(null);
  const [pendingSeries, setPendingSeries] = useState<Nullable<SeriesSelection>>(null);
  const [genresAutofilled, setGenresAutofilled] = useState(initialSeriesGenresHint !== null);
  const [seriesGenresHint, setSeriesGenresHint] = useState<null | SeriesGenresHint>(
    initialSeriesGenresHint,
  );
  const [seriesGenresSuggestion, setSeriesGenresSuggestion] = useState<null | {
    genres: string[];
    seriesName: string;
    source: SeriesGenresSource;
  }>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (coverState.kind !== "selected") return;
    const url = coverState.previewUrl;
    return () => URL.revokeObjectURL(url);
  }, [coverState]);

  useEffect(() => {
    if (!focusDedication) return;
    const id = requestAnimationFrame(() => {
      const field = document.getElementById("book-dedication");
      if (field instanceof HTMLTextAreaElement) {
        field.scrollIntoView({ block: "center" });
        field.focus();
      }
    });
    return () => cancelAnimationFrame(id);
  }, [focusDedication]);

  function handleCoverChange(next: CoverState) {
    inputOutsideFormRef.current += 1;
    setCoverState(next);
    setCoverError(null);
  }

  const { exceedsTotalMessage, rejectedMessageOf, resolver } = useBookFormValidation(mode);

  const defaultFormValues: DefaultValues<CreateBookFormValues> = openedEdit?.values ?? {
    ...createDefaults,
    ...restoredDraft?.values,
  };
  const initialPagesCount =
    typeof defaultFormValues.pagesCount === "number" ? defaultFormValues.pagesCount : undefined;

  const {
    clearErrors,
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    reset,
    setError,
    setValue,
    subscribe,
    trigger,
  } = useForm<CreateBookFormValues, unknown, CreateBookFormOutput>({
    defaultValues: defaultFormValues,
    mode: "onTouched",
    resolver,
    reValidateMode: "onChange",
    shouldFocusError: false,
  });

  const formValues = useWatch({ control }) as CreateBookFormValues;
  const currentValues: BookEditValues = { ...formValues, ...adoption?.values };
  const hasTypedPublisher = publisherSelection === null && publisherQuery.trim() !== "";

  function locallyChangedGuardKeys(baseline: BookEditBaseline): EditBookGuardKey[] {
    return listChangedBookGroups({
      baseline: baseline.values,
      cover: { state: coverState, uploaded: uploadedCover },
      current: currentValues,
      hasTypedPublisher,
    });
  }

  function adoptSavedGroups({
    book,
    guardKeys,
  }: {
    book: EditableBook;
    guardKeys: readonly EditBookGuardKey[];
  }) {
    const saved = bookViewToFormState(book);
    if (guardKeys.includes("authors")) setAuthorSelections(saved.authorSelections);
    if (guardKeys.includes("publisher")) {
      setPublisherSelection(saved.publisherSelection);
      setPublisherQuery(saved.publisherSelection?.name ?? "");
    }
    if (guardKeys.includes("seriesPlacement")) {
      setSeriesSelection(saved.seriesSelection);
      setSeriesConflict(null);
      setPendingSeries(null);
    }
    if (guardKeys.includes("ownership")) setLoanContactSelection(saved.loanContactSelection);
    if (guardKeys.includes("cover")) {
      setCoverState(savedCoverState(saved.cover));
      setCoverError(null);
      setUploadedCover(null);
    }

    const outdatedKeys = listChangedGuardKeys({ baseline: saved.values, current: getValues() });
    const formKeys = guardKeys.filter((guardKey) => guardKey !== "cover");
    if (!isSaved && !formKeys.some((guardKey) => outdatedKeys.includes(guardKey))) return;
    setAdoption({
      fields: formKeys.flatMap((guardKey) => [...BOOK_EDIT_FIELDS[guardKey]]),
      values: pickEditGroups({ guardKeys: formKeys, values: saved.values }),
    });
  }

  if (
    editedBook?.editGuard !== undefined &&
    editSession !== null &&
    editSession.book !== editedBook
  ) {
    const keptKeys = isSaved ? [] : locallyChangedGuardKeys(editSession.baseline);
    setEditSession(
      rebaseBookEditSession({ book: editedBook, changedKeys: keptKeys, session: editSession }),
    );
    adoptSavedGroups({
      book: editedBook,
      guardKeys: EDIT_BOOK_GUARD_KEYS.filter((guardKey) => !keptKeys.includes(guardKey)),
    });
  }

  useEffect(() => {
    if (adoption === null) return;
    reset({ ...getValues(), ...adoption.values }, KEPT_FORM_STATE);
    clearErrors(adoption.fields);
    setAdoption(null);
  }, [adoption, clearErrors, getValues, reset]);

  const editConflict = editSession?.conflict ?? null;
  const hasEditConflict = editConflict !== null;
  const hadEditConflictRef = useRef(hasEditConflict);

  useEffect(() => {
    if (hadEditConflictRef.current && !hasEditConflict) {
      if (saveButtonRef.current?.disabled === false) saveButtonRef.current.focus();
      else focusTitle();
    }
    hadEditConflictRef.current = hasEditConflict;
  }, [hasEditConflict]);

  const editBaseline = editSession?.baseline ?? null;
  const changedGroups = listChangedBookGroups({
    baseline: editBaseline?.values ?? createBaseline,
    cover: { state: coverState, uploaded: uploadedCover },
    current: currentValues,
    hasTypedPublisher,
  });
  const isFormDirty = !isSaved && changedGroups.length > 0;
  const exit = useBookFormExit({
    cancelHref: originHref(),
    focusFallback: focusTitle,
    isDirty: isFormDirty,
    isPending: isPending || isImagePending,
    isUnresolved: !isSaved && (mode === "edit" ? outcome.isUnresolved : isRepeatUnsafe),
    onLeave: () => clearBookFormDraft(draftKey),
  });
  const hasDraftChanges =
    !isSaved && !exit.isLeaving && changedGroups.some((guardKey) => guardKey !== "cover");

  function originHref(): string {
    if (bookId !== null) return fromDedications ? "/dedications" : `/books/${bookId}`;
    if (initialSeries !== null) return `/series/${initialSeries.selection.id}`;
    if (initialPublisher?.kind === "catalog") return `/publishers/${initialPublisher.id}`;
    return "/books";
  }

  useEffect(() => {
    if (!hasDraftChanges) {
      clearBookFormDraft(draftKey);
      return;
    }
    function persist() {
      writeBookFormDraft({
        draft: {
          authorSelections,
          baseline: editBaseline,
          loanContactSelection,
          locale,
          publisherEdited,
          publisherQuery,
          publisherSelection,
          seriesSelection,
          values: getValues(),
        },
        storageKey: draftKey,
      });
    }
    persist();
    const unsubscribe = subscribe({ callback: persist, formState: { values: true } });
    return unsubscribe;
  }, [
    authorSelections,
    draftKey,
    editBaseline,
    getValues,
    hasDraftChanges,
    loanContactSelection,
    locale,
    publisherEdited,
    publisherQuery,
    publisherSelection,
    seriesSelection,
    subscribe,
  ]);

  const titleValue = useWatch({ control, name: "title" }) ?? "";
  const descriptionValue = useWatch({ control, name: "description" }) ?? "";
  const dedicationValue = useWatch({ control, name: "dedication" }) ?? "";
  const readingStatusValue = useWatch({ control, name: "readingStatus" }) ?? "not_started";
  const ownershipStatusValue = useWatch({ control, name: "ownershipStatus" }) ?? "none";
  const genresValue = useWatch({ control, name: "genres" }) ?? [];
  const tagsValue = useWatch({ control, name: "tags" }) ?? [];
  const searchedTagColors = useSearchedTagColors();
  const formatsValue = useWatch({ control, name: "formats" }) ?? [];
  const isFavoriteValue = useWatch({ control, name: "isFavorite" }) ?? false;
  const inQueueValue = useWatch({ control, name: "addToReadingQueue" }) ?? false;
  const ratingValue = useWatch({ control, name: "readingProgress.rating" });
  const partNumberValue = useWatch({ control, name: "partNumber" });
  const basicInfoComplete = useSectionCompletion(control, BASIC_INFO_FIELDS);

  function clearAutofilledGenres() {
    setValue("genres", [], { shouldDirty: true, shouldValidate: true });
    setGenresAutofilled(false);
    setSeriesGenresHint(null);
  }

  function handlePublisherQueryChange(next: string) {
    inputOutsideFormRef.current += 1;
    typedPublisherRef.current = next;
    setPublisherQuery(next);
  }

  function clearSuggestedPublisher() {
    setPublisherSuggestion({ kind: "none" });
    setPublisherSelection(null);
    setPublisherQuery("");
    setValue("publisherId", undefined, { shouldDirty: false });
    setValue("publisherName", undefined, { shouldDirty: false });
  }

  function handlePublisherSelectionChange(selection: null | PublisherSelection) {
    setPublisherEdited(true);
    setPublisherSuggestion({ kind: "none" });
    setPublisherSelection(selection);
    if (selection === null) {
      setValue("publisherId", undefined, { shouldDirty: true, shouldValidate: true });
      setValue("publisherName", undefined, { shouldDirty: true, shouldValidate: true });
      return;
    }
    if (selection.kind === "catalog") {
      setValue("publisherName", undefined, { shouldDirty: true, shouldValidate: true });
      setValue("publisherId", selection.id, { shouldDirty: true, shouldValidate: true });
      return;
    }
    setValue("publisherId", undefined, { shouldDirty: true, shouldValidate: true });
    setValue("publisherName", selection.name, { shouldDirty: true, shouldValidate: true });
  }

  function blockPublisherSubmit(message: string): PublisherSubmitGate {
    setError("publisherName", { message });
    return { kind: "blocked" };
  }

  async function resolvePublisherBeforeSubmit(
    session: FeedbackSession,
  ): Promise<PublisherSubmitGate> {
    if (publisherSelection !== null) return { kind: "ready" };

    const typedName = publisherQuery.trim();
    if (typedName.length === 0) return { kind: "ready" };
    if (typedName.length < PUBLISHER_LOOKUP.minNameLength) {
      return blockPublisherSubmit(t("publisher.nameTooShort"));
    }

    let candidates: PublisherDuplicateCandidate[];
    try {
      candidates = await queryClient.fetchQuery({
        ...publisherDuplicateCandidatesQueryOptions({ locale, name: typedName }),
        staleTime: 0,
      });
    } catch {
      if (!isFeedbackSessionCurrent(session)) return { kind: "blocked" };
      return blockPublisherSubmit(t("publisher.lookupFailed"));
    }
    if (!isFeedbackSessionCurrent(session)) return { kind: "blocked" };

    const [firstReliable, secondReliable] = candidates.filter(isReliableMatch);
    if (secondReliable !== undefined) return blockPublisherSubmit(t("publisher.ambiguous"));
    if (firstReliable !== undefined) {
      handlePublisherSelectionChange({
        id: firstReliable.id,
        kind: "catalog",
        name: firstReliable.name,
      });
      setPublisherQuery(firstReliable.name);
      return { kind: "resolved", publisherId: firstReliable.id };
    }
    if (candidates.length > 0) {
      return blockPublisherSubmit(t("publisher.pickOrConfirmCustom", { name: typedName }));
    }
    return blockPublisherSubmit(t("publisher.confirmCustom", { name: typedName }));
  }

  function syncPublisherSuggestion(selection: null | SeriesSelection) {
    if (mode !== "create") return;
    const suggestion = resolveSeriesPublisherSuggestion({
      isPublisherEdited: publisherEdited,
      publisherSelection: publisherSuggestion.kind === "apply" ? null : publisherSelection,
      seriesSelection: selection,
    });

    if (suggestion.kind === "none") {
      if (publisherSuggestion.kind === "none") return;
      clearSuggestedPublisher();
      return;
    }

    setPublisherSuggestion(suggestion);
    setPublisherSelection(suggestion.publisher);
    setPublisherQuery(suggestion.publisher.name);
    setValue("publisherId", suggestion.publisher.id, { shouldDirty: false });
    setValue("publisherName", undefined, { shouldDirty: false });
  }

  function requestSeriesSelection(selection: null | SeriesSelection) {
    if (
      selection !== null &&
      hasSeriesAuthorsConflict({
        bookAuthors: authorSelections,
        seriesAuthors: selection.authors,
      })
    ) {
      setPendingSeries(selection);
      return;
    }
    applySeriesSelection(selection);
  }

  function acceptSeriesAuthors() {
    if (pendingSeries === null) return;
    const isAlreadyLinked =
      pendingSeries.kind === "existing" &&
      seriesSelection?.kind === "existing" &&
      seriesSelection.id === pendingSeries.id;
    if (isAlreadyLinked) {
      setSeriesSelection(pendingSeries);
      handleAuthorsChange(pendingSeries.authors);
    } else {
      applySeriesSelection(pendingSeries);
    }
    setPendingSeries(null);
  }

  function writeSeriesValues(selection: null | SeriesSelection) {
    setValue("seriesId", selection?.kind === "existing" ? selection.id : undefined, {
      shouldDirty: true,
    });
    setValue("newSeries", selection?.kind === "new" ? selection.draft : undefined, {
      shouldDirty: true,
      shouldValidate: true,
    });
    clearErrors(selection === null ? ["partNumber", "seriesId"] : "seriesId");
  }

  function applySeriesSelection(selection: null | SeriesSelection) {
    setSeriesConflict(null);
    setSeriesSelection(selection);
    syncPublisherSuggestion(selection);
    writeSeriesValues(selection);
    if (
      selection !== null &&
      selection.authors.length > 0 &&
      !areAuthorsDerivedFromSeries({
        bookAuthors: authorSelections,
        seriesAuthors: selection.authors,
      })
    ) {
      handleAuthorsChange(selection.authors);
    }

    const genresSuggestion = resolveSeriesGenresSuggestion(selection);
    setSeriesGenresSuggestion(null);

    if (selection === null) {
      if (genresAutofilled) clearAutofilledGenres();
      return;
    }

    const current = getValues("genres") ?? [];
    const replaceable = current.length === 0 || genresAutofilled;

    if (genresSuggestion.kind === "none") {
      if (genresAutofilled) clearAutofilledGenres();
      return;
    }

    if (replaceable) {
      setValue("genres", genresSuggestion.genres, { shouldDirty: true, shouldValidate: true });
      setGenresAutofilled(true);
      setSeriesGenresHint({ seriesName: selection.name, source: genresSuggestion.source });
      return;
    }

    setSeriesGenresSuggestion({
      genres: genresSuggestion.genres,
      seriesName: selection.name,
      source: genresSuggestion.source,
    });
  }

  function handleLoanContactChange(selection: LoanContactSelection | null) {
    setLoanContactSelection(selection);
    setValue(
      "loanInfo.loanContactId",
      selection?.kind === "picked" ? selection.contactId : undefined,
      { shouldDirty: true },
    );
    void trigger(LOAN_PERSON_FIELD_PATHS);
  }

  function handleAuthorsChange(next: AuthorSelection[]) {
    setAuthorSelections(next);
    setValue("authors", next.map(authorSelectionToReference), {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  useEffect(() => {
    if (seriesSelection?.kind !== "existing" || seriesSelection.totalBooks === undefined) return;
    if (typeof partNumberValue !== "number") return;
    if (partNumberValue > seriesSelection.totalBooks) {
      setError("partNumber", {
        message: exceedsTotalMessage,
        type: BOOK_SERIES_ERROR_CODES.partNumberExceedsTotal,
      });
    } else {
      clearErrors("partNumber");
    }
  }, [clearErrors, exceedsTotalMessage, partNumberValue, seriesSelection, setError]);

  useInvalidFieldFocus({
    attempt: submitCount + lateErrorCount,
    containerRef: formRef,
    isBusy: isPending,
  });

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const previewGenres = genresValue.map((key) => genreNameByKey.get(key) ?? key);
  const bookTags = props.mode === "edit" ? props.book.tags : [];
  function tagColorOf(name: string): TagColor {
    return (
      searchedTagColors.get(name.toLowerCase()) ??
      bookTags.find((tag) => tag.name.toLowerCase() === name.toLowerCase())?.color ??
      TAG_COLOR_DEFAULT
    );
  }
  const previewTags = tagsValue
    .filter((value): value is string => typeof value === "string")
    .map((name) => ({ color: tagColorOf(name), name }));
  const previewFormats = formatsValue.filter(isBookFormat);
  const previewRating = typeof ratingValue === "number" ? ratingValue : undefined;

  const previewAuthorName = authorSelections.map((selection) => selection.name).join(", ");
  const previewPublisherName = publisherSelection?.name ?? "";
  const authorsErrorMessage = firstErrorMessage(errors.authors);
  const publisherError = errors.publisherName ?? errors.publisherId;

  const isAuthorsLocked =
    seriesSelection !== null &&
    areAuthorsDerivedFromSeries({
      bookAuthors: authorSelections,
      seriesAuthors: seriesSelection.authors,
    });

  const isGuardReady =
    editedBook === null || (editedBook.editGuard !== undefined && !hasEditConflict);
  const hasNothingToSave = mode === "edit" && !isFormDirty;
  const isSaveBlocked =
    isImagePending ||
    isChildDialogOpen ||
    isRenewingGuards ||
    exit.isLeaving ||
    !isGuardReady ||
    hasNothingToSave;
  const rejectedText = mode === "edit" ? t("submit.editError") : t("submit.error");
  const saveHint = saveHintText();

  function saveHintText(): Nullable<string> {
    if (isImagePending) return tForm("waitForUpload");
    if (uploadMedia.isPending) return tForm("media.uploading");
    if (hasNothingToSave && isGuardReady && !isSaved && !isPending) return tForm("noChanges");
    return null;
  }

  function branchCopy(
    field: "ownershipStatus" | "readingStatus" | "series",
  ): Pick<PendingDiscard, "description" | "title"> {
    if (mode === "create") {
      return {
        description: tForm("branch.option.description"),
        title: tForm("branch.option.title"),
      };
    }
    return {
      description: t(`editConfirm.${field}.description`),
      title: t(`editConfirm.${field}.title`),
    };
  }

  function requestReadingStatusChange(next: ReadingStatus, apply: () => void) {
    const { readingProgress, readingStatus } = getValues();
    const lostFields = readingProgressLoss({
      next,
      progress: readingProgress,
      status: readingStatus ?? "not_started",
    });
    if (lostFields.length === 0) {
      apply();
      return;
    }
    setPendingDiscard({
      ...branchCopy("readingStatus"),
      apply: () => {
        for (const field of lostFields) setValue(`readingProgress.${field}`, undefined);
        apply();
      },
    });
  }

  function requestOwnershipStatusChange(next: OwnershipStatus, apply: () => void) {
    const values = getValues();
    const ownershipStatus = values.ownershipStatus ?? "none";
    const keepsLoan =
      mode === "create" && ownershipUsesLoan(ownershipStatus) && ownershipUsesLoan(next);
    const hasData =
      ownershipBlockHasData(ownershipStatus, values.purchaseInfo) ||
      ownershipBlockHasData(ownershipStatus, values.deliveryInfo) ||
      ownershipBlockHasData(ownershipStatus, values.loanInfo);
    if (next === ownershipStatus || keepsLoan || !hasData) {
      apply();
      return;
    }
    const cleared = mode === "create" ? createBookFormDefaults : CLEARED_OWNERSHIP;
    setPendingDiscard({
      ...branchCopy("ownershipStatus"),
      apply: () => {
        setValue("purchaseInfo", cleared.purchaseInfo, { shouldValidate: true });
        setValue("deliveryInfo", cleared.deliveryInfo, { shouldValidate: true });
        setValue("loanInfo", cleared.loanInfo, { shouldValidate: true });
        setLoanContactSelection(null);
        apply();
      },
    });
  }

  function requestShippingOff(apply: () => void) {
    if (!shipmentHasData(getValues("deliveryInfo"))) {
      apply();
      return;
    }
    setPendingDiscard({
      apply,
      description: tForm("branch.shippingOff.description"),
      title: tForm("branch.shippingOff.title"),
    });
  }

  function requestSoloChange(apply: () => void) {
    setPendingDiscard({ ...branchCopy("series"), apply });
  }

  function requestQueueRemoval(apply: () => void) {
    setPendingDiscard({
      apply,
      description: t("editConfirm.queue.description"),
      title: t("editConfirm.queue.title"),
    });
  }

  function showClientErrors(clientErrors: FieldErrors<CreateBookFormValues>) {
    const isUnplaced = hasErrorWithoutField({ errors: clientErrors, values: getValues() });
    setFormError(isUnplaced ? tForm("errors.invalidFields") : null);
  }

  function submitForm({
    event,
    isRepeatConfirmed,
  }: {
    event?: FormEvent<HTMLFormElement>;
    isRepeatConfirmed: boolean;
  }) {
    return handleSubmit(async (values) => {
      if (preparingRef.current || isSaveBlocked) return;
      if (isRepeatUnsafe && !isRepeatConfirmed) return;
      preparingRef.current = true;
      setPreparing(true);
      setFormError(null);
      setCoverError(null);
      setSeriesConflict(null);
      try {
        await submitBook({ isRepeatConfirmed, values });
      } finally {
        preparingRef.current = false;
        if (mountedRef.current) setPreparing(false);
      }
    }, showClientErrors)(event);
  }

  async function submitBook({
    isRepeatConfirmed,
    values,
  }: {
    isRepeatConfirmed: boolean;
    values: CreateBookFormOutput;
  }) {
    const session = captureFeedbackSession();
    if (
      seriesSelection?.kind === "existing" &&
      seriesSelection.totalBooks !== undefined &&
      typeof values.partNumber === "number" &&
      values.partNumber > seriesSelection.totalBooks
    ) {
      setError("partNumber", {
        message: exceedsTotalMessage,
        type: BOOK_SERIES_ERROR_CODES.partNumberExceedsTotal,
      });
      return;
    }

    const publisherGate = await resolvePublisherBeforeSubmit(session);
    if (publisherGate.kind === "blocked") return;

    const payload = buildQueuePriorityPayload(pruneStatusPayload(values));
    payload.authors = authorSelections.map(authorSelectionToReference);
    if (publisherGate.kind === "resolved") {
      payload.publisherId = publisherGate.publisherId;
      payload.publisherName = undefined;
    }

    if (coverState.kind === "selected") {
      const mediaId = await uploadCover({ cover: coverState, session });
      if (mediaId === null) return;
      payload.coverMediaId = mediaId;
    } else if (coverState.kind === "removed") {
      payload.coverMediaId = null;
    }

    if (editSession === null) {
      await submitCreate({ isRepeatConfirmed, payload });
      return;
    }
    await submitEdit({
      baseline: editSession.baseline,
      dedicationEntered: typeof values.dedication === "string" && values.dedication.trim() !== "",
      submitted: payload,
    });
  }

  async function uploadCover({
    cover,
    session,
  }: {
    cover: Extract<CoverState, { kind: "selected" }>;
    session: FeedbackSession;
  }): Promise<Nullable<string>> {
    if (uploadedCover?.file === cover.file) return uploadedCover.mediaId;
    try {
      const media = await uploadMedia.mutateAsync({ crop: cover.crop, file: cover.file });
      if (!isFeedbackSessionCurrent(session)) return null;
      stagedMedia.stage(media.id);
      setUploadedCover({ file: cover.file, mediaId: media.id });
      return media.id;
    } catch (error) {
      if (isFeedbackSessionCurrent(session)) setCoverError(imageUploadErrorOf(error));
      return null;
    }
  }

  function submitCreate({
    isRepeatConfirmed,
    payload,
  }: {
    isRepeatConfirmed: boolean;
    payload: CreateBookFormOutput;
  }) {
    setUnconfirmedTitle(null);
    createdBookCheck.reset();
    return outcome.submit({
      allowsRepeat: isRepeatConfirmed,
      onRejected: ({ error, isMounted }) => {
        if (isMounted) showServerError(error);
        else toast.error(t("submit.error"));
      },
      onSaved: ({ isMounted, result }) => {
        stagedMedia.keep(payload.coverMediaId);
        if (result !== undefined) finishCreate({ created: result, isMounted });
      },
      refreshVerified: null,
      verify: () => {
        if (mountedRef.current) {
          setUnconfirmedTitle(payload.title);
          createdBookCheck.mutate(payload.title);
        }
        return Promise.resolve(false);
      },
      write: () => createBook.mutateAsync(payload),
    });
  }

  function finishCreate({ created, isMounted }: { created: BookView; isMounted: boolean }) {
    clearBookFormDraft(draftKey);
    if (created.ownershipStatus === "want_to_buy") {
      toast.success(t("submit.success"), {
        action: {
          label: t("submit.wantToBuyAction"),
          onClick: () => router.push("/books-to-buy"),
        },
      });
    } else {
      linkSavedToast({ toastId: toast.success(t("submit.success")), write: created });
    }
    if (isMounted) exit.leaveSaved(`/books/${created.id}`);
  }

  async function submitEdit({ baseline, dedicationEntered, submitted }: EditSubmission) {
    const edit = buildBookEditPatch({ baseline, submitted });
    if (edit.kind === "unchanged") {
      finishEdit({ dedicationEntered, isMounted: mountedRef.current });
      return;
    }
    if (edit.kind === "unguarded") {
      void reviewEditConflict(edit.guardKeys);
      return;
    }
    await submitUpdate({ dedicationEntered, payload: edit.request, submitted });
  }

  function finishEdit({
    dedicationEntered,
    isMounted,
    result,
  }: {
    dedicationEntered: boolean;
    isMounted: boolean;
    result?: unknown;
  }) {
    setEditSession((session) => (session === null ? null : { ...session, isSaved: true }));
    clearBookFormDraft(draftKey);
    if (fromDedications) {
      if (dedicationEntered) {
        linkSavedToast({ toastId: toast.success(tDedications("added")), write: result });
      }
      if (isMounted) exit.leaveSaved("/dedications");
      return;
    }
    linkSavedToast({ toastId: toast.success(t("submit.editSuccess")), write: result });
    if (isMounted) exit.leaveSaved(`/books/${bookId}`);
  }

  function continueEdit({ payload, saved, submitted }: SavedEdit) {
    const current = getValues();
    const laterKeys = listChangedGuardKeys({ baseline: submitted, current });
    const isPublisherUnpicked =
      current.publisherId === undefined &&
      current.publisherName === undefined &&
      typedPublisherRef.current.trim() !== "";
    const sentKeys = EDIT_BOOK_GUARD_KEYS.filter(
      (guardKey) => payload.expectedEdit[guardKey] !== undefined,
    );
    const { guard, values } = bookEditBaseline(saved);
    const hasFreshGuard = saved.editGuard !== undefined;
    setEditSession((session) =>
      session === null
        ? null
        : adoptSavedEdit({
            guardKeys: sentKeys,
            saved: { guard: hasFreshGuard ? guard : session.baseline.guard, values },
            session,
          }),
    );
    adoptSavedGroups({
      book: saved,
      guardKeys: sentKeys.filter(
        (guardKey) =>
          guardKey !== "cover" &&
          !laterKeys.includes(guardKey) &&
          !(guardKey === "publisher" && isPublisherUnpicked),
      ),
    });
    toast.success(tForm("laterInput"));
    if (!hasFreshGuard) void renewGuards(sentKeys);
  }

  async function renewGuards(guardKeys: readonly EditBookGuardKey[]) {
    if (bookId === null) return;
    setRenewingGuards(true);
    try {
      const fresh = bookEditBaseline(await readFreshBook(bookId));
      setEditSession((session) =>
        session === null ? null : renewSavedGuards({ fresh, guardKeys, session }),
      );
    } catch {
      return;
    } finally {
      setRenewingGuards(false);
    }
  }

  function setConflictReview(review: BookEditConflict["review"]) {
    setEditSession((session) =>
      session === null || session.conflict === null
        ? session
        : { ...session, conflict: { ...session.conflict, review } },
    );
  }

  async function reviewEditConflict(guardKeys: EditBookGuardKey[]) {
    if (bookId === null) return;
    const feedbackSession = captureFeedbackSession();
    setEditSession((session) =>
      session === null ? null : { ...session, conflict: { guardKeys, review: "loading" } },
    );
    try {
      await queryClient.refetchQueries(
        { exact: true, queryKey: bookKeys.detail(bookId) },
        { throwOnError: true },
      );
      if (isFeedbackSessionCurrent(feedbackSession)) setConflictReview("ready");
    } catch {
      if (isFeedbackSessionCurrent(feedbackSession)) setConflictReview("failed");
    }
  }

  function resolveEditConflict({
    choice,
    guardKey,
  }: {
    choice: EditConflictChoice;
    guardKey: EditBookGuardKey;
  }) {
    if (editSession === null) return;
    setEditSession(resolveBookEditConflict({ guardKey, session: editSession }));
    if (choice === "mine") return;
    adoptSavedGroups({
      book: editSession.book,
      guardKeys: [guardKey],
    });
  }

  function submitUpdate({ dedicationEntered, payload, submitted }: UpdateSubmission) {
    let savedBook: Nullable<EditableBook> = null;
    return outcome.submit({
      allowsRepeat: true,
      onRejected: ({ error, isMounted }) => {
        if (!isMounted) {
          toast.error(t("submit.editError"));
          return;
        }
        const conflictKeys = bookEditConflictKeys({ error, request: payload });
        if (conflictKeys !== null) {
          void reviewEditConflict(conflictKeys);
          return;
        }
        const unconfirmed = unconfirmedReadingLosses(error);
        if (unconfirmed === null) {
          showServerError(error);
          return;
        }
        requestReadingLossConfirmation({
          dedicationEntered,
          losses: readingLossesToConfirm({
            alreadyConfirmed: payload.confirmedLosses ?? [],
            unconfirmed,
          }),
          payload,
          submitted,
        });
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        stagedMedia.keep(payload.coverMediaId);
        const saved = result ?? savedBook;
        if (isMounted && hasLaterInput && saved !== null) {
          continueEdit({ payload, saved, submitted });
          return;
        }
        finishEdit({ dedicationEntered, isMounted, result });
      },
      readInput: () => ({ outsideForm: inputOutsideFormRef.current, values: getValues() }),
      refreshVerified: () => syncBookEdit(payload),
      verify: async () => {
        if (bookId === null) return false;
        savedBook = await readFreshBook(bookId);
        const reading = buildBookEditPatch({ baseline: bookEditBaseline(savedBook), submitted });
        return reading.kind === "unchanged";
      },
      write: () => updateBook.mutateAsync(payload),
    });
  }

  function requestReadingLossConfirmation({
    dedicationEntered,
    losses,
    payload,
    submitted,
  }: UpdateSubmission & { losses: ReadingLossField[] }) {
    const fields = format.list(
      losses.map((field) => t(`editConfirm.readingLoss.fields.${field}`)),
      { type: "conjunction" },
    );
    setPendingDiscard({
      apply: () =>
        void submitUpdate({
          dedicationEntered,
          payload: { ...payload, confirmedLosses: losses },
          submitted,
        }),
      description: t("editConfirm.readingLoss.description", { fields }),
      title: t("editConfirm.readingLoss.title"),
    });
  }

  function showServerError(error: unknown) {
    if (isApiErrorStatus(error, HTTP_STATUS.notFound) && seriesSelection?.kind === "existing") {
      void reportMissingRecord(seriesSelection.id);
      return;
    }
    if (error instanceof ApiError && error.code === PUBLISHER_NAME_ERROR_CODES.ambiguousName) {
      setError("publisherName", { message: t("publisher.ambiguous"), type: "server" });
      return;
    }
    const { isFullyHandled } = applyMappedFieldErrors<CreateBookFormValues>({
      error,
      form: { setError },
      targetOf: serverErrorTarget,
    });
    if (!isFullyHandled) setFormError(rejectedText);
  }

  function serverErrorTarget(fieldError: ApiFieldError) {
    const path = bookErrorFieldOf({ field: fieldError.field, values: getValues() });
    if (path === null) return null;
    const conflict = toSeriesPartNumberConflict(fieldError);
    if (conflict !== null) setSeriesConflict(conflict);
    switch (fieldError.code) {
      case BOOK_SERIES_ERROR_CODES.authorsConflict:
        void offerFreshSeriesAuthors();
        return { message: t("series.authorsConflict.field"), path };
      case BOOK_SERIES_ERROR_CODES.partNumberExceedsTotal:
        return { message: exceedsTotalMessage, path };
      case TAG_ERROR_CODES.bookTagLimitExceeded:
        return { message: t("classification.tagsLimitReached", { max: BOOK_TAGS_MAX }), path };
      default:
        return { message: rejectedMessageOf(path), path };
    }
  }

  async function reportMissingRecord(seriesId: string) {
    const session = captureFeedbackSession();
    const isSeriesGone = await readFreshSeries(seriesId).then(
      () => false,
      (error: unknown) => isApiErrorStatus(error, HTTP_STATUS.notFound),
    );
    if (!isFeedbackSessionCurrent(session)) return;
    if (isSeriesGone) void queryClient.invalidateQueries({ queryKey: seriesKeys.searchScope() });
    if (!isSeriesGone || getValues("seriesId") !== seriesId) {
      setFormError(rejectedText);
      return;
    }
    const message = t("bookType.errors.seriesGone");
    setError("seriesId", { message, type: "server" });
    setLateErrorCount((count) => count + 1);
  }

  async function offerFreshSeriesAuthors() {
    if (seriesSelection?.kind !== "existing") return;
    const session = captureFeedbackSession();
    let fresh: ExistingSeriesSelection;
    try {
      fresh = toExistingSeriesSelection(await readFreshSeries(seriesSelection.id));
    } catch {
      return;
    }
    if (!isFeedbackSessionCurrent(session) || getValues("seriesId") !== fresh.id) return;
    setSeriesSelection(fresh);
    const isConflicting = hasSeriesAuthorsConflict({
      bookAuthors: authorSelections,
      seriesAuthors: fresh.authors,
    });
    if (isConflicting) setPendingSeries(fresh);
  }

  function focusAfterAuthorsChoice(event: Event) {
    event.preventDefault();
    if (isAuthorsLocked) {
      authorsFocus.fieldProps.inputRef.current?.focus();
      return;
    }
    document.getElementById("book-series")?.focus();
  }

  const isCollapsible = mode === "create";
  const descriptionRemaining = BOOK_DESCRIPTION_MAX - descriptionValue.length;

  useEffect(() => {
    const form = formRef.current;
    if (form === null) return;
    function blockImplicitSubmit(event: KeyboardEvent) {
      if (event.isComposing) return;
      if (event.key !== "Enter" || event.defaultPrevented) return;
      if (!(event.target instanceof HTMLInputElement)) return;
      const isPickerInput = event.target.closest("[cmdk-root]") !== null;
      if (!isPickerInput) event.preventDefault();
    }
    form.addEventListener("keydown", blockImplicitSubmit);
    return () => form.removeEventListener("keydown", blockImplicitSubmit);
  }, []);

  return (
    <form
      className="grid gap-6 pb-24 sm:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      noValidate
      onSubmit={(event) => void submitForm({ event, isRepeatConfirmed: false })}
      ref={formRef}
    >
      <fieldset className="contents" disabled={isPending} role="presentation">
        <div className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2">
          {formError === null ? null : (
            <div className="scroll-mt-24 rounded-lg outline-none" ref={focusOnMount} tabIndex={-1}>
              <FormBanner variant="error">{formError}</FormBanner>
            </div>
          )}
          {editSession === null || editConflict === null ? null : (
            <BookEditConflictNotice
              book={editSession.book}
              conflict={editConflict}
              control={control}
              getValues={getValues}
              mySelections={{
                authorSelections,
                loanContactSelection,
                publisherSelection,
                seriesSelection,
              }}
              onResolve={resolveEditConflict}
              onReview={() => void reviewEditConflict(editConflict.guardKeys)}
            />
          )}

          <FormSection
            complete={basicInfoComplete}
            completeLabel={t("form.sectionComplete")}
            description={t("basicInfo.description")}
            icon="book"
            title={t("basicInfo.title")}
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1">
                <Label htmlFor="book-title">{t("fields.title")}</Label>
                <span aria-hidden className="text-destructive">
                  *
                </span>
              </div>
              <Input
                aria-describedby={errors.title ? "book-title-error" : undefined}
                aria-invalid={errors.title !== undefined}
                aria-required="true"
                autoComplete="off"
                className="h-10"
                id="book-title"
                placeholder={t("fields.titlePlaceholder")}
                {...register("title")}
              />
              <FieldError error={errors.title} id="book-title-error" />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="book-original-title">
                {t("editionDetails.fields.originalTitle")}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {t("fields.optional")}
                </span>
              </Label>
              <Input
                aria-describedby={errors.originalTitle ? "book-original-title-error" : undefined}
                aria-invalid={errors.originalTitle !== undefined}
                autoComplete="off"
                className="h-10"
                id="book-original-title"
                placeholder={t("editionDetails.fields.originalTitlePlaceholder")}
                {...register("originalTitle", { setValueAs: emptyToNull })}
              />
              <FieldError error={errors.originalTitle} id="book-original-title-error" />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1">
                <Label {...authorsFocus.labelProps}>{t("fields.author")}</Label>
                <span aria-hidden className="text-destructive">
                  *
                </span>
              </div>
              <Controller
                control={control}
                name="authors"
                render={() => (
                  <AuthorsField
                    describedBy={
                      authorsErrorMessage === undefined
                        ? AUTHORS_FIELD.hintId
                        : `${AUTHORS_FIELD.errorId} ${AUTHORS_FIELD.hintId}`
                    }
                    invalid={errors.authors !== undefined}
                    isReadOnly={isAuthorsLocked}
                    onChange={handleAuthorsChange}
                    value={authorSelections}
                    {...authorsFocus.fieldProps}
                  />
                )}
              />
              <p className="text-xs text-muted-foreground" id={AUTHORS_FIELD.hintId}>
                {isAuthorsLocked ? t("fields.authorsFromSeries") : t("fields.authorHint")}
              </p>
              {authorsErrorMessage === undefined ? null : (
                <p className="text-xs text-destructive" id={AUTHORS_FIELD.errorId} role="alert">
                  {authorsErrorMessage}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label className="cursor-pointer" onClick={focusPublisherInput}>
                {t("fields.publisher")}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {t("fields.optional")}
                </span>
              </Label>
              <PublisherAutocomplete
                describedBy={
                  publisherError
                    ? `${PUBLISHER_FIELD.hintId} ${PUBLISHER_FIELD.errorId}`
                    : PUBLISHER_FIELD.hintId
                }
                invalid={publisherError !== undefined}
                label={t("fields.publisher")}
                onChange={handlePublisherSelectionChange}
                onQueryChange={handlePublisherQueryChange}
                placeholder={t("fields.publisherPlaceholder")}
                query={publisherQuery}
                value={publisherSelection}
              />
              <p
                aria-live="polite"
                className="text-xs text-muted-foreground"
                id={PUBLISHER_FIELD.hintId}
              >
                {publisherSuggestion.kind === "apply"
                  ? t("fields.publisherSeriesHint", {
                      count: publisherSuggestion.bookCount,
                      name: publisherSuggestion.publisher.name,
                    })
                  : t("fields.publisherHint")}
              </p>
              <FieldError error={publisherError} id={PUBLISHER_FIELD.errorId} />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="book-description">
                {t("fields.description")}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {t("fields.optional")}
                </span>
              </Label>
              <Textarea
                aria-describedby={
                  errors.description
                    ? "book-description-error book-description-counter"
                    : "book-description-counter"
                }
                aria-invalid={errors.description !== undefined}
                id="book-description"
                maxLength={BOOK_DESCRIPTION_MAX}
                placeholder={t("fields.descriptionPlaceholder")}
                {...register("description", { setValueAs: emptyToNull })}
              />
              <div className="flex items-center justify-between gap-2">
                <FieldError error={errors.description} id="book-description-error" />
                <span
                  className="ml-auto text-xs text-muted-foreground tabular-nums data-[low=true]:text-destructive"
                  data-low={descriptionRemaining < 0}
                  id="book-description-counter"
                >
                  {descriptionValue.length}/{BOOK_DESCRIPTION_MAX}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="book-dedication">
                {t("editionDetails.fields.dedication")}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {t("fields.optional")}
                </span>
              </Label>
              <Textarea
                aria-describedby={
                  errors.dedication
                    ? "book-dedication-error book-dedication-counter"
                    : "book-dedication-counter"
                }
                aria-invalid={errors.dedication !== undefined}
                id="book-dedication"
                maxLength={BOOK_DEDICATION_MAX}
                placeholder={t("editionDetails.fields.dedicationPlaceholder")}
                {...register("dedication", { setValueAs: emptyToNull })}
              />
              <div className="flex items-center justify-between gap-2">
                <FieldError error={errors.dedication} id="book-dedication-error" />
                <span
                  className="ml-auto text-xs text-muted-foreground tabular-nums"
                  id="book-dedication-counter"
                >
                  {dedicationValue.length}/{BOOK_DEDICATION_MAX}
                </span>
              </div>
            </div>
          </FormSection>

          <BookTypeSection
            authorSelections={authorSelections}
            control={control}
            errors={errors}
            onChildOpenChange={setChildDialogOpen}
            onRequestSoloChange={requestSoloChange}
            onSeriesSelectionChange={requestSeriesSelection}
            seriesConflict={seriesConflict}
            seriesSelection={seriesSelection}
            setValue={setValue}
          />

          <ClassificationSection
            control={control}
            errors={errors}
            genresHint={seriesGenresHint}
            genresSuggestion={
              seriesGenresSuggestion === null
                ? null
                : {
                    genres: seriesGenresSuggestion.genres,
                    onApply: () => {
                      setValue("genres", seriesGenresSuggestion.genres, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                      setGenresAutofilled(true);
                      setSeriesGenresHint({
                        seriesName: seriesGenresSuggestion.seriesName,
                        source: seriesGenresSuggestion.source,
                      });
                      setSeriesGenresSuggestion(null);
                    },
                    onDismiss: () => setSeriesGenresSuggestion(null),
                    source: seriesGenresSuggestion.source,
                  }
            }
            isCollapsible={isCollapsible}
            onGenresUserEdit={() => {
              setGenresAutofilled(false);
              setSeriesGenresHint(null);
              setSeriesGenresSuggestion(null);
            }}
            tagColorOf={tagColorOf}
          />

          <ReadingStatusSection
            control={control}
            errors={errors}
            initialPagesCount={initialPagesCount}
            isCollapsible={isCollapsible}
            onRequestChange={requestReadingStatusChange}
          />

          <OwnershipStatusSection
            control={control}
            errors={errors}
            isCollapsible={isCollapsible}
            loanContact={loanContactSelection}
            mode={mode}
            onChildOpenChange={setChildDialogOpen}
            onLoanContactChange={handleLoanContactChange}
            onRequestChange={requestOwnershipStatusChange}
            onRequestShippingOff={requestShippingOff}
            register={register}
            setValue={setValue}
          />

          <FormatSection control={control} isCollapsible={isCollapsible} />

          <EditionDetailsSection
            control={control}
            errors={errors}
            isCollapsible={isCollapsible}
            register={register}
          />

          <LibraryOrganizationSection
            control={control}
            errors={errors}
            isCollapsible={isCollapsible}
            onChildOpenChange={setChildDialogOpen}
            onRequestQueueRemoval={
              mode === "edit" && initial?.values.addToReadingQueue === true
                ? requestQueueRemoval
                : undefined
            }
            setValue={setValue}
          />

          {mode === "edit" ? (
            <UnknownOutcomeNotice state={outcome.notice} />
          ) : (
            <CreatedBookCheck
              check={createdBookCheck}
              isRepeatDisabled={isSaveBlocked}
              onRepeat={() => void submitForm({ isRepeatConfirmed: true })}
              unconfirmedTitle={unconfirmedTitle}
            />
          )}

          <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center gap-3 bg-background/80 px-5 pt-3 safe-bottom backdrop-blur-xl backdrop-saturate-150 sm:sticky sm:inset-x-auto sm:z-10 sm:-mx-1 sm:justify-end sm:rounded-t-xl sm:px-4 sm:py-3">
            {saveHint === null ? null : (
              <p
                className="w-full text-sm text-muted-foreground sm:mr-auto sm:w-auto"
                id={SAVE_HINT_ID}
              >
                {saveHint}
              </p>
            )}
            <Button
              className="h-11 flex-1 sm:h-10 sm:flex-none"
              disabled={isPending}
              onClick={exit.requestCancel}
              type="button"
              variant="secondary"
            >
              {t("actions.cancel")}
            </Button>
            <Button
              aria-describedby={saveHint === null ? undefined : SAVE_HINT_ID}
              className="h-11 flex-1 sm:h-10 sm:flex-none"
              disabled={isPending || isSaveBlocked || isRepeatUnsafe}
              loading={isPending}
              ref={saveButtonRef}
              type="submit"
            >
              <UiIcon name={mode === "edit" ? "check" : "plus"} size={16} />
              {submitLabel({ isPending, mode, t })}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:slide-in-from-bottom-2 lg:sticky lg:top-[calc(var(--shell-header-height)+theme(spacing.4))]">
          <CoverField
            disabled={isPending}
            hadInitialCover={initialCover !== null}
            onChange={handleCoverChange}
            onPendingChange={setImagePending}
            state={coverState}
            uploadError={coverError}
          />
          <BookPreview
            authorName={previewAuthorName}
            coverSeed={bookId ?? "new-book"}
            coverSrc={coverPreviewSrc(coverState)}
            description={descriptionValue}
            formats={previewFormats}
            genres={previewGenres}
            inQueue={inQueueValue}
            isFavorite={isFavoriteValue}
            ownershipStatus={ownershipStatusValue}
            publisherName={previewPublisherName}
            rating={previewRating}
            readingStatus={readingStatusValue}
            tags={previewTags}
            title={titleValue}
          />
        </div>
      </fieldset>

      <SeriesAuthorsConflictDialog
        bookAuthors={authorSelections}
        onCloseAutoFocus={focusAfterAuthorsChoice}
        onKeepBookAuthors={() => setPendingSeries(null)}
        onUseSeriesAuthors={acceptSeriesAuthors}
        open={pendingSeries !== null}
        seriesAuthors={pendingSeries?.authors ?? []}
      />

      <DiscardChangesDialog
        cancelLabel={t("editConfirm.cancel")}
        confirmLabel={t("editConfirm.confirm")}
        description={pendingDiscard?.description ?? ""}
        onConfirm={() => {
          pendingDiscard?.apply();
          setPendingDiscard(null);
        }}
        onOpenChange={(open) => {
          if (!open) setPendingDiscard(null);
        }}
        open={pendingDiscard !== null}
        title={pendingDiscard?.title ?? ""}
      />

      <DiscardChangesDialog {...exit.discardDialog} description={tDiscardChanges("leavePage")} />
    </form>
  );
}

function focusTitle() {
  document.getElementById("book-title")?.focus();
}

function isBookFormat(value: unknown): value is BookFormat {
  return typeof value === "string" && (FORMAT_OPTIONS as readonly string[]).includes(value);
}

function savedCoverState(cover: Nullable<MediaView>): CoverState {
  return cover === null ? { kind: "empty" } : { kind: "existing", media: cover };
}

function submitLabel({
  isPending,
  mode,
  t,
}: {
  isPending: boolean;
  mode: BookFormMode;
  t: ReturnType<typeof useTranslations<"books">>;
}): string {
  if (mode === "edit") return isPending ? t("actions.saving") : t("actions.save");
  return isPending ? t("actions.submitting") : t("actions.submit");
}

function toSeriesPartNumberConflict(fieldError: ApiFieldError): null | SeriesPartNumberConflict {
  if (fieldError.code !== BOOK_SERIES_PART_NUMBER_TAKEN_CODE) return null;
  const meta = fieldError.meta;
  if (!meta) return null;
  const { bookId, bookTitle, partNumber } = meta;
  if (!bookId || !bookTitle || !partNumber) return null;
  const parsed = Number(partNumber);
  if (!Number.isFinite(parsed)) return null;
  return { bookId, bookTitle, partNumber: parsed };
}
