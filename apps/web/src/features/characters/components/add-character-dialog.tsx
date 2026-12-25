"use client";

import type {
  BookCharacterSummaryQuery,
  BookView,
  CharacterGlobalSummaryView,
  Nullable,
} from "@app/shared";
import type { ReactNode } from "react";

import { CHARACTER_ERROR_CODES, normalizeName } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { milliseconds } from "date-fns";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useSpeciesLabel } from "@/features/species";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { isApiErrorCode } from "@/lib/api-errors";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import { characterKeys } from "../api/character-keys";
import { useBookCharacterLookup } from "../api/use-book-characters";
import { useCharacterSuggestions } from "../api/use-character-suggestions";
import { useConfirmCharacterInBook } from "../api/use-confirm-character-in-book";
import { useCreateCharacterInBook } from "../api/use-create-character-in-book";
import { duplicateCandidatesQueryOptions } from "../api/use-duplicate-candidates";
import {
  toCreateNewCharacterInBook,
  toLinkExistingCharacterInBook,
} from "../model/add-character-schema";
import { rosterDisplayName } from "../model/characters-roster-query";
import { DuplicateCharacterSuggestion } from "./duplicate-character-suggestion";

const PICKER = {
  inBookLimit: 5,
  skeletonCount: 2,
  viewport: "min-h-64 sm:min-h-72",
} as const;

type AddCharacterCompletion =
  | { inlineSelection: InlineCharacterSelection; onOpenDetails?: never; onOpenEdit?: never }
  | {
      inlineSelection?: undefined;
      onOpenDetails: (characterId: string) => void;
      onOpenEdit: (characterId: string) => void;
    };

type AddCharacterDialogProps = AddCharacterCompletion & {
  book: BookView;
  bookContext: BookCharacterSummaryQuery;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type ConfirmedCharacter = {
  characterId: string;
  origin: "created" | "existing" | "linked";
};

type CreateIntent = "details" | "quick";

type DuplicateWarning = {
  intent: CreateIntent;
  query: string;
  unmatched: CharacterGlobalSummaryView[];
};

type InlineCharacterSelection = {
  initialName: string;
  notice: string;
  onConfirmed: (character: ConfirmedCharacter) => void;
};

export function AddCharacterDialog({
  book,
  bookContext,
  onCloseAutoFocus,
  onOpenChange,
  open,
  ...completion
}: AddCharacterDialogProps) {
  const t = useTranslations("characters.add");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="extended"
      title={t("title")}
    >
      <AddCharacterPicker
        {...dialog.form}
        book={book}
        bookContext={bookContext}
        completion={completion}
        key={book.id}
      />
    </FormDialogFrame>
  );
}

function AddCharacterPicker({
  book,
  bookContext,
  completion,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & {
  book: BookView;
  bookContext: BookCharacterSummaryQuery;
  completion: AddCharacterCompletion;
}) {
  const t = useTranslations("characters.add");
  const tDuplicate = useTranslations("characters.duplicate");
  const tStates = useTranslations("characters.states");
  const tToast = useTranslations("characters.toast");
  const speciesLabel = useSpeciesLabel();

  const queryClient = useQueryClient();
  const createInBook = useCreateCharacterInBook();
  const confirmInBook = useConfirmCharacterInBook();
  const outcome = useSubmissionOutcome();
  const mountedRef = useMountedRef();
  const isCheckingRef = useRef(false);
  const { inlineSelection } = completion;

  const [query, setQuery] = useState(inlineSelection?.initialName ?? "");
  const [warning, setWarning] = useState<Nullable<DuplicateWarning>>(null);
  const [pendingIntent, setPendingIntent] = useState<Nullable<CreateIntent>>(null);
  const [isCheckingDuplicates, setCheckingDuplicates] = useState(false);
  const [formError, setFormError] = useState<Nullable<string>>(null);

  const inBook = useBookCharacterLookup({
    bookContext,
    bookId: book.id,
    pageSize: PICKER.inBookLimit,
    query,
  });
  const suggestions = useCharacterSuggestions({ bookContext, bookId: book.id, query });

  const inBookMatches = inBook.data?.items ?? [];
  const reusable = suggestions.data?.suggestions ?? [];
  const shownCandidateIds = new Set([
    ...inBookMatches.map((character) => character.characterId),
    ...reusable.map((candidate) => candidate.id),
  ]);

  const isLoading = inBook.isLoading || suggestions.isLoading;
  const hasLookupError = inBook.isError || suggestions.isError;
  const hasNoMatch = !isLoading && !hasLookupError && shownCandidateIds.size === 0;
  const activeWarning = warning !== null && warning.query === query ? warning : null;
  const isBusy = isCheckingDuplicates || outcome.isBusy;
  const isWriteBlocked = isBusy || outcome.isUnresolved;
  const busyIntent = isBusy ? pendingIntent : null;
  const hasExactInBook =
    inlineSelection !== undefined &&
    inBookMatches.some((character) =>
      [character.name, character.displayName].some(
        (name) => name !== null && normalizeName(name) === normalizeName(query),
      ),
    );
  const canCreate =
    activeWarning === null &&
    !hasExactInBook &&
    (inlineSelection === undefined || (!isLoading && !hasLookupError));

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: false,
    isPending: isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  function changeQuery(next: string) {
    setWarning(null);
    setFormError(null);
    setQuery(next);
  }

  function openInBook(characterId: string) {
    if (completion.inlineSelection === undefined) {
      const { onOpenDetails } = completion;
      onDone(() => onOpenDetails(characterId));
      return;
    }
    onDone();
    completion.inlineSelection.onConfirmed({ characterId, origin: "existing" });
  }

  function reviewCandidate(characterId: string) {
    if (completion.inlineSelection === undefined) {
      openInBook(characterId);
      return;
    }
    linkCharacter(characterId);
  }

  function refreshLookups() {
    void queryClient.invalidateQueries({ queryKey: characterKeys.bookRosterFiniteScope(book.id) });
    void queryClient.invalidateQueries({ queryKey: characterKeys.suggestionsScope(book.id) });
  }

  function createCharacter(intent: CreateIntent) {
    setFormError(null);
    setPendingIntent(intent);
    void outcome.submit({
      onRejected: ({ isMounted }) => {
        if (isMounted) setFormError(tToast("createError"));
        else toast.error(tToast("createError"));
      },
      onSaved: ({ isMounted, result }) => {
        if (result !== undefined) finishCreate({ characterId: result.id, intent, isMounted });
      },
      refreshVerified: null,
      verify: null,
      write: async () => {
        try {
          return await createInBook.mutateAsync({
            bookId: book.id,
            input: toCreateNewCharacterInBook(query),
          });
        } catch (error) {
          if (mountedRef.current) refreshLookups();
          throw error;
        }
      },
    });
  }

  function finishCreate({
    characterId,
    intent,
    isMounted,
  }: {
    characterId: string;
    intent: CreateIntent;
    isMounted: boolean;
  }) {
    if (!isMounted) {
      toast.success(tToast("created"));
      return;
    }
    if (completion.inlineSelection !== undefined) {
      onDone();
      completion.inlineSelection.onConfirmed({ characterId, origin: "created" });
      return;
    }
    const { onOpenEdit } = completion;
    if (intent === "details") {
      onDone(() => onOpenEdit(characterId));
      return;
    }
    onDone();
    toast.success(tToast("created"), {
      action: { label: tToast("fillProfile"), onClick: () => onOpenEdit(characterId) },
      duration: milliseconds({ seconds: 8 }),
    });
  }

  function linkCharacter(characterId: string) {
    setFormError(null);
    setPendingIntent(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (!isMounted) {
          toast.error(t("linkError"));
          return;
        }
        if (!isApiErrorCode(error, CHARACTER_ERROR_CODES.alreadyLinkedToBook)) {
          setFormError(t("linkError"));
          return;
        }
        if (inlineSelection !== undefined) {
          openInBook(characterId);
          return;
        }
        setFormError(t("exactInBook"));
        refreshLookups();
      },
      onSaved: ({ isMounted }) => {
        if (inlineSelection === undefined || !isMounted) toast.success(tToast("linked"));
        if (!isMounted) return;
        onDone();
        inlineSelection?.onConfirmed({ characterId, origin: "linked" });
      },
      refreshVerified: null,
      verify: () => confirmInBook({ bookId: book.id, characterId }),
      write: () =>
        createInBook.mutateAsync({
          bookId: book.id,
          input: toLinkExistingCharacterInBook(characterId),
        }),
    });
  }

  function endDuplicateCheck() {
    isCheckingRef.current = false;
    setCheckingDuplicates(false);
  }

  async function requestCreate(intent: CreateIntent) {
    if (isCheckingRef.current) return;
    isCheckingRef.current = true;
    setCheckingDuplicates(true);
    setFormError(null);
    setPendingIntent(intent);
    const scope = captureSession();
    try {
      const { candidates } = await queryClient.fetchQuery({
        ...duplicateCandidatesQueryOptions({
          name: query,
          ...(book.series === null ? {} : { seriesId: book.series.id }),
        }),
        staleTime: 0,
      });
      endDuplicateCheck();
      if (!mountedRef.current || !isCurrentSession(scope)) return;

      if (candidates.length === 0) {
        createCharacter(intent);
        return;
      }

      setWarning({
        intent,
        query,
        unmatched: candidates.filter((candidate) => !shownCandidateIds.has(candidate.id)),
      });
    } catch {
      endDuplicateCheck();
      if (mountedRef.current && isCurrentSession(scope)) setFormError(tDuplicate("checkFailed"));
    }
  }

  return (
    <div aria-busy={isBusy} className="flex min-h-0 flex-1 flex-col cramped:flex-none">
      <fieldset className="contents" disabled={isBusy} role="presentation">
        <FormDialogBody>
          {inlineSelection === undefined ? null : (
            <p className="text-sm text-muted-foreground">{inlineSelection.notice}</p>
          )}
          <DebouncedSearchInput
            clearLabel={t("searchClear")}
            label={t("searchLabel")}
            onClear={() => changeQuery("")}
            onSearch={changeQuery}
            placeholder={t("searchPlaceholder")}
            value={query}
          />

          <div className={PICKER.viewport}>
            {query === "" ? (
              <p className="text-sm text-muted-foreground">{t("searchHint")}</p>
            ) : (
              <div className="flex flex-col gap-4">
                {isLoading ? (
                  <div aria-busy className="flex flex-col gap-2" role="status">
                    <span className="sr-only">{tStates("loading")}</span>
                    {Array.from({ length: PICKER.skeletonCount }, (_, index) => (
                      <Skeleton className="h-14 w-full rounded-lg" key={index} />
                    ))}
                  </div>
                ) : null}

                {hasLookupError ? (
                  <p className="text-sm text-error">{tStates("errorDescription")}</p>
                ) : null}

                {activeWarning === null || outcome.isUnresolved ? null : (
                  <DuplicateCharacterSuggestion
                    candidates={activeWarning.unmatched}
                    isCreating={isBusy}
                    onCreateAnyway={() => createCharacter(activeWarning.intent)}
                    onReview={reviewCandidate}
                    reviewLabel={inlineSelection === undefined ? undefined : t("select")}
                  />
                )}

                {inBookMatches.length > 0 ? (
                  <CandidateSection title={t("inBookTitle")}>
                    {inBookMatches.map((character) => (
                      <CandidateRow
                        actionLabel={inlineSelection === undefined ? t("open") : t("select")}
                        avatarUrl={(character.portrait ?? character.avatar)?.urls.thumb ?? null}
                        disabled={isBusy}
                        key={character.id}
                        name={rosterDisplayName(character)}
                        onAction={() => openInBook(character.characterId)}
                        variant="secondary"
                      />
                    ))}
                  </CandidateSection>
                ) : null}

                {reusable.length > 0 ? (
                  <CandidateSection title={t("reusableTitle")}>
                    {reusable.map((candidate) => (
                      <CandidateRow
                        actionLabel={t("link")}
                        avatarUrl={candidate.avatar?.urls.thumb ?? null}
                        disabled={isWriteBlocked}
                        hint={speciesLabel(candidate.species)}
                        key={candidate.id}
                        name={candidate.name}
                        onAction={() => linkCharacter(candidate.id)}
                      />
                    ))}
                  </CandidateSection>
                ) : null}

                {hasNoMatch ? (
                  <p className="text-sm text-muted-foreground">{t("noMatch")}</p>
                ) : null}

                {hasExactInBook ? (
                  <p className="text-sm text-muted-foreground" role="status">
                    {t("exactInBook")}
                  </p>
                ) : null}

                {canCreate ? (
                  <div className="flex flex-col gap-2 max-sm:gap-y-3">
                    <Button
                      className="w-full justify-start"
                      disabled={isWriteBlocked}
                      loading={busyIntent === "quick"}
                      onClick={() => void requestCreate("quick")}
                      size="card"
                      type="button"
                      variant="secondary"
                    >
                      <UiIcon name="plus" size={16} />
                      {t("createNew", { name: query })}
                    </Button>
                    {inlineSelection === undefined ? (
                      <Button
                        className="w-full justify-start"
                        disabled={isWriteBlocked}
                        loading={busyIntent === "details"}
                        onClick={() => void requestCreate("details")}
                        size="card"
                        type="button"
                        variant="ghost"
                      >
                        <UiIcon name="edit" size={16} />
                        {t("createWithProfile")}
                        <UiIcon className="ml-auto" name="arrow-right" size={16} />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
          <UnknownOutcomeNotice state={outcome.notice} />
        </FormDialogBody>
      </fieldset>

      <div className="flex shrink-0 border-t border-border px-4 py-3 safe-bottom sm:justify-end sm:px-6">
        <Button
          className="min-h-11 grow sm:min-h-10 sm:grow-0"
          disabled={isBusy}
          onClick={onCancel}
          type="button"
          variant="secondary"
        >
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}

function CandidateRow({
  actionLabel,
  avatarUrl,
  disabled,
  hint,
  name,
  onAction,
  variant,
}: {
  actionLabel: string;
  avatarUrl: Nullable<string>;
  disabled?: boolean;
  hint?: Nullable<string>;
  name: string;
  onAction: () => void;
  variant?: "secondary";
}) {
  return (
    <li className="flex items-center gap-3 rounded-lg border border-border p-2.5">
      <Avatar className="size-9" size="sm">
        {avatarUrl === null ? null : <AvatarImage alt={name} src={avatarUrl} />}
        <AvatarFallback>{name.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground">{name}</span>
        {hint === undefined || hint === null ? null : (
          <span className="truncate text-xs text-muted-foreground">{hint}</span>
        )}
      </div>
      <Button disabled={disabled} onClick={onAction} size="sm" type="button" variant={variant}>
        {actionLabel}
      </Button>
    </li>
  );
}

function CandidateSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-sans text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}
