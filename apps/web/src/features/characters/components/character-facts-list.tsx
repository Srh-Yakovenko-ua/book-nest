"use client";

import type { BookCharacterView, CharacterAggregateFactView, Nullable } from "@app/shared";

import { CHARACTER_FACT_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";

import type { CharacterFactBook } from "../model/character-fact-books";
import type { CharacterFactFormTarget } from "../model/character-fact-form-schema";

import { useCharacterAggregateFactsInfinite } from "../api/use-character-aggregate-facts-infinite";
import { useCharacterFactsInfinite } from "../api/use-character-facts-infinite";
import { toCharacterFactsSearch } from "../model/character-details-query";
import { characterFactBooksOf, factBookChoiceOf } from "../model/character-fact-books";
import { useCharacterFactsFilters } from "../model/use-character-details-query";
import { CharacterFactFormDialog } from "./character-fact-form-dialog";
import { CharacterFactsContent } from "./character-facts-content";
import { CharacterFactsRevealDialog } from "./character-facts-reveal-dialog";
import { CharacterFactsScopeBar } from "./character-facts-scope-bar";
import { DeleteCharacterFactDialog } from "./delete-character-fact-dialog";

type CharacterFactsListProps = {
  appearances: BookCharacterView[];
  characterId: string;
};

type FactsOverlay =
  | {
      book: CharacterFactBook;
      kind: "reveal";
      open: boolean;
    }
  | {
      fact: CharacterAggregateFactView;
      isDeleted: boolean;
      kind: "delete";
      neighborIds: string[];
      open: boolean;
    }
  | { kind: "form"; open: boolean; session: number; target: CharacterFactFormTarget };

export function CharacterFactsList({ appearances, characterId }: CharacterFactsListProps) {
  const t = useTranslations("characters.facts");
  const tHub = useTranslations("characters.page.hub");
  const [{ factBookId, q }, setFilters] = useCharacterFactsFilters();
  const [explicitBookId, setExplicitBookId] = useState<Nullable<string>>(null);
  const factBooks = characterFactBooksOf({ appearances, factBookId });
  const { books, filter, scoped } = factBooks;
  const explicitBook = scoped !== null && scoped.id === explicitBookId ? scoped : null;
  const safeFacts = useCharacterAggregateFactsInfinite({
    bookId: filter?.id ?? null,
    characterId,
    q,
  });
  const bookFacts = useCharacterFactsInfinite({ bookId: explicitBook?.id ?? null, characterId, q });
  const [overlay, setOverlay] = useState<Nullable<FactsOverlay>>(null);
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const explicitToggleRef = useRef<HTMLButtonElement>(null);
  useReleaseOrphanedHistorySentinel();

  const facts = explicitBook === null ? safeFacts : bookFacts;
  const items: CharacterAggregateFactView[] =
    explicitBook === null
      ? (safeFacts.data?.pages ?? []).flatMap((page) => page.items)
      : (bookFacts.data?.pages ?? []).flatMap((page) =>
          page.items.map((fact) => ({ ...fact, book: explicitBook })),
        );
  const resultTotal = facts.data?.pages[0]?.totalCount ?? null;
  const createBooks = factBookChoiceOf({ books, scoped });
  const hasSearch = toCharacterFactsSearch(q) !== "";
  const isEmpty = facts.data !== undefined && items.length === 0 && !hasSearch;

  function clearSearch() {
    void setFilters({ q: null });
    searchInputRef.current?.focus();
  }

  function changeBookFilter(bookId: Nullable<string>) {
    setExplicitBookId(null);
    void setFilters({ factBookId: bookId });
  }

  function openForm(target: CharacterFactFormTarget, trigger: Nullable<HTMLElement>) {
    returnFocusRef.current = trigger;
    setOverlay((current) => ({
      kind: "form",
      open: true,
      session: (current?.kind === "form" ? current.session : 0) + 1,
      target,
    }));
  }

  function openCreate(trigger: Nullable<HTMLElement>) {
    if (createBooks === null) return;
    openForm({ books: createBooks, mode: "create" }, trigger);
  }

  function openDelete(fact: CharacterAggregateFactView, trigger: Nullable<HTMLElement>) {
    returnFocusRef.current = trigger;
    const index = items.findIndex((item) => item.id === fact.id);
    const neighborIds = [items[index + 1], items[index - 1]].flatMap((neighbor) =>
      neighbor === undefined ? [] : [neighbor.id],
    );
    setOverlay({ fact, isDeleted: false, kind: "delete", neighborIds, open: true });
  }

  function toggleExplicitView() {
    if (scoped === null) return;
    if (explicitBook !== null) {
      setExplicitBookId(null);
      return;
    }
    setOverlay({ book: scoped, kind: "reveal", open: true });
  }

  function confirmExplicitView(book: CharacterFactBook) {
    setExplicitBookId(book.id);
    closeOverlay();
  }

  function showBookRecords(bookId: string) {
    if (explicitBook?.id === bookId) return;
    const book = books.find((entry) => entry.id === bookId);
    if (book === undefined) return;
    setExplicitBookId(null);
    void setFilters({ factBookId: books.length > 1 ? bookId : null, q: null });
    setOverlay({ book, kind: "reveal", open: true });
  }

  function finishDelete() {
    setOverlay((current) =>
      current?.kind === "delete" ? { ...current, isDeleted: true, open: false } : current,
    );
  }

  function focusAfterDelete(event: Event, neighborIds: string[]) {
    const target = findFactMenuTrigger(sectionRef.current, neighborIds) ?? addButtonRef.current;
    if (target === null || !target.isConnected) return;
    event.preventDefault();
    target.focus();
  }

  function focusExplicitToggle(event: Event) {
    const toggle = explicitToggleRef.current;
    if (toggle === null || !toggle.isConnected) return;
    event.preventDefault();
    toggle.focus();
  }

  function returnFocus(event: Event) {
    const trigger = returnFocusRef.current;
    if (trigger === null || !trigger.isConnected) return;
    event.preventDefault();
    trigger.focus();
  }

  function closeOverlay() {
    setOverlay((current) => (current === null ? null : { ...current, open: false }));
  }

  return (
    <section className="flex flex-col gap-4" ref={sectionRef}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-heading text-lg text-ink sm:text-xl">{tHub("factsHeading")}</h2>
          {hasSearch || resultTotal === null || resultTotal === 0 ? null : (
            <p className="text-sm text-muted-foreground">{t("count", { count: resultTotal })}</p>
          )}
        </div>
        {isEmpty ? null : (
          <Button
            className="h-10 self-start"
            onClick={(event) => openCreate(event.currentTarget)}
            ref={addButtonRef}
          >
            <UiIcon name="plus" size={16} />
            {t("add")}
          </Button>
        )}
      </header>
      <CharacterFactsScopeBar
        books={factBooks}
        explicitBook={explicitBook}
        onBookChange={changeBookFilter}
        onToggleExplicitView={toggleExplicitView}
        toggleRef={explicitToggleRef}
      />
      {isEmpty ? null : (
        <DebouncedSearchInput
          clearLabel={t("search.clear")}
          inputRef={searchInputRef}
          label={t("search.label")}
          maxLength={CHARACTER_FACT_INPUT_LIMITS.searchMax}
          onClear={clearSearch}
          onSearch={(value) => void setFilters({ q: value })}
          placeholder={t("search.placeholder")}
          value={q}
        />
      )}
      <CharacterFactsContent
        addButtonRef={addButtonRef}
        facts={facts}
        hasSearch={hasSearch}
        items={items}
        onAdd={() => openCreate(null)}
        onClearSearch={clearSearch}
        onDelete={openDelete}
        onEdit={(fact, trigger) => openForm({ fact, mode: "edit" }, trigger)}
        totalCount={resultTotal ?? items.length}
      />

      {overlay?.kind === "form" ? (
        <CharacterFactFormDialog
          characterId={characterId}
          fallbackFocusRef={addButtonRef}
          key={overlay.session}
          onClose={closeOverlay}
          onShowBookRecords={showBookRecords}
          open={overlay.open}
          returnFocusRef={returnFocusRef}
          target={overlay.target}
        />
      ) : null}

      {overlay?.kind === "delete" ? (
        <DeleteCharacterFactDialog
          fact={overlay.fact}
          onClose={closeOverlay}
          onCloseAutoFocus={(event) =>
            overlay.isDeleted ? focusAfterDelete(event, overlay.neighborIds) : returnFocus(event)
          }
          onDeleted={finishDelete}
          open={overlay.open}
          scope={{ bookId: overlay.fact.book.id, characterId }}
        />
      ) : null}

      {overlay?.kind === "reveal" ? (
        <CharacterFactsRevealDialog
          book={overlay.book}
          onCancel={closeOverlay}
          onCloseAutoFocus={focusExplicitToggle}
          onConfirm={confirmExplicitView}
          open={overlay.open}
        />
      ) : null}
    </section>
  );
}

function findFactMenuTrigger(
  section: Nullable<HTMLElement>,
  factIds: string[],
): Nullable<HTMLElement> {
  for (const factId of factIds) {
    const trigger = section?.querySelector<HTMLElement>(
      `[data-fact-menu-trigger="${CSS.escape(factId)}"]`,
    );
    if (trigger !== undefined && trigger !== null) return trigger;
  }
  return null;
}
