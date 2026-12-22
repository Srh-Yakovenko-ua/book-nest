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
import { useState } from "react";
import { toast } from "sonner";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useSpeciesLabel } from "@/features/species";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { isApiErrorCode } from "@/lib/api-errors";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import { useBookCharacterLookup } from "../api/use-book-characters";
import { useCharacterSuggestions } from "../api/use-character-suggestions";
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
  viewport: "h-64 overflow-y-auto pr-1 sm:h-72",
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
  const tCommon = useTranslations("common");
  const [isSaving, setSaving] = useState(false);
  const isLocked = completion.inlineSelection !== undefined && isSaving;

  return (
    <Dialog
      onOpenChange={(next) => {
        if (next || !isLocked) onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent
        className="sm:max-w-lg"
        closeLabel={tCommon("close")}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        {open ? (
          <AddCharacterPicker
            book={book}
            bookContext={bookContext}
            completion={completion}
            onClose={() => onOpenChange(false)}
            onSavingChange={setSaving}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AddCharacterPicker({
  book,
  bookContext,
  completion,
  onClose,
  onSavingChange,
}: {
  book: BookView;
  bookContext: BookCharacterSummaryQuery;
  completion: AddCharacterCompletion;
  onClose: () => void;
  onSavingChange: (isSaving: boolean) => void;
}) {
  const t = useTranslations("characters.add");
  const tDuplicate = useTranslations("characters.duplicate");
  const tStates = useTranslations("characters.states");
  const tToast = useTranslations("characters.toast");
  const speciesLabel = useSpeciesLabel();

  const queryClient = useQueryClient();
  const createInBook = useCreateCharacterInBook();
  const mountedRef = useMountedRef();
  const { inlineSelection } = completion;

  const [query, setQuery] = useState(inlineSelection?.initialName ?? "");
  const [warning, setWarning] = useState<Nullable<DuplicateWarning>>(null);
  const [pendingIntent, setPendingIntent] = useState<Nullable<CreateIntent>>(null);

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
  const isBusy = pendingIntent !== null || createInBook.isPending;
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

  function changeQuery(next: string) {
    setWarning(null);
    setQuery(next);
  }

  function openInBook(characterId: string) {
    onClose();
    if (completion.inlineSelection === undefined) {
      completion.onOpenDetails(characterId);
      return;
    }
    completion.inlineSelection.onConfirmed({ characterId, origin: "existing" });
  }

  function reviewCandidate(characterId: string) {
    if (completion.inlineSelection === undefined) {
      openInBook(characterId);
      return;
    }
    linkCharacter(characterId);
  }

  function createCharacter(intent: CreateIntent) {
    onSavingChange(true);
    createInBook.mutate(
      { bookId: book.id, input: toCreateNewCharacterInBook(query) },
      {
        onError: () => {
          setPendingIntent(null);
          toast.error(tToast("createError"));
        },
        onSettled: () => onSavingChange(false),
        onSuccess: (character) => {
          onClose();
          if (completion.inlineSelection !== undefined) {
            completion.inlineSelection.onConfirmed({
              characterId: character.id,
              origin: "created",
            });
            return;
          }
          const { onOpenEdit } = completion;
          if (intent === "details") {
            onOpenEdit(character.id);
            return;
          }
          toast.success(tToast("created"), {
            action: { label: tToast("fillProfile"), onClick: () => onOpenEdit(character.id) },
            duration: milliseconds({ seconds: 8 }),
          });
        },
      },
    );
  }

  function linkCharacter(characterId: string) {
    onSavingChange(true);
    createInBook.mutate(
      { bookId: book.id, input: toLinkExistingCharacterInBook(characterId) },
      {
        onError: (error) => {
          if (
            inlineSelection !== undefined &&
            isApiErrorCode(error, CHARACTER_ERROR_CODES.alreadyLinkedToBook)
          ) {
            openInBook(characterId);
            return;
          }
          toast.error(t("linkError"));
        },
        onSettled: () => onSavingChange(false),
        onSuccess: () => {
          if (inlineSelection === undefined) {
            toast.success(tToast("created"));
            onClose();
            return;
          }
          onClose();
          inlineSelection.onConfirmed({ characterId, origin: "linked" });
        },
      },
    );
  }

  async function requestCreate(intent: CreateIntent) {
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
      if (!mountedRef.current || !isCurrentSession(scope)) return;

      if (candidates.length === 0) {
        createCharacter(intent);
        return;
      }

      setPendingIntent(null);
      setWarning({
        intent,
        query,
        unmatched: candidates.filter((candidate) => !shownCandidateIds.has(candidate.id)),
      });
    } catch {
      setPendingIntent(null);
      if (isCurrentSession(scope)) toast.error(tDuplicate("checkFailed"));
    }
  }

  return (
    <div className="flex flex-col gap-4">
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

            {activeWarning === null ? null : (
              <DuplicateCharacterSuggestion
                candidates={activeWarning.unmatched}
                isCreating={createInBook.isPending}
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
                    disabled={inlineSelection !== undefined && isBusy}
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
                    disabled={isBusy}
                    hint={speciesLabel(candidate.species)}
                    key={candidate.id}
                    name={candidate.name}
                    onAction={() => linkCharacter(candidate.id)}
                  />
                ))}
              </CandidateSection>
            ) : null}

            {hasNoMatch ? <p className="text-sm text-muted-foreground">{t("noMatch")}</p> : null}

            {hasExactInBook ? (
              <p className="text-sm text-muted-foreground" role="status">
                {t("exactInBook")}
              </p>
            ) : null}

            {canCreate ? (
              <div className="flex flex-col gap-2">
                <Button
                  className="w-full justify-start"
                  disabled={isBusy}
                  loading={pendingIntent === "quick"}
                  onClick={() => void requestCreate("quick")}
                  type="button"
                  variant="secondary"
                >
                  <UiIcon name="plus" size={16} />
                  {t("createNew", { name: query })}
                </Button>
                {inlineSelection === undefined ? (
                  <Button
                    className="w-full justify-start"
                    disabled={isBusy}
                    loading={pendingIntent === "details"}
                    onClick={() => void requestCreate("details")}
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

      <DialogFooter>
        <Button
          disabled={inlineSelection !== undefined && createInBook.isPending}
          onClick={onClose}
          type="button"
          variant="secondary"
        >
          {t("cancel")}
        </Button>
      </DialogFooter>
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
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}
