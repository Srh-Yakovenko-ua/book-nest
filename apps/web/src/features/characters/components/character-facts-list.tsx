"use client";

import type { BookCharacterView, CharacterAggregateFactView, Nullable } from "@app/shared";

import { CHARACTER_FACT_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";

import type { CharacterBookContext } from "../model/character-book-context";
import type { CharacterFactFormTarget } from "../model/character-fact-form-schema";

import { useCharacterAggregateFactsInfinite } from "../api/use-character-aggregate-facts-infinite";
import { contextBookIdOf } from "../model/character-book-context";
import { toCharacterFactsSearch } from "../model/character-details-query";
import { characterFactBooksOf, factBookChoiceOf } from "../model/character-fact-books";
import { useCharacterFactsSearch } from "../model/use-character-details-query";
import { CharacterBookContextSelect } from "./character-book-context-select";
import { CharacterFactFormDialog } from "./character-fact-form-dialog";
import { CharacterFactsContent, toCharacterFactsView } from "./character-facts-content";
import { DeleteCharacterFactDialog } from "./delete-character-fact-dialog";

type CharacterFactsListProps = {
  appearances: BookCharacterView[];
  characterId: string;
  context: Extract<CharacterBookContext, { kind: "book" } | { kind: "global" }>;
  onSelectBook: (bookId: Nullable<string>) => void;
  unfilteredTotal: Nullable<number>;
};

type FactsOverlay =
  | {
      fact: CharacterAggregateFactView;
      isDeleted: boolean;
      kind: "delete";
      neighborIds: string[];
      open: boolean;
    }
  | { kind: "form"; open: boolean; session: number; target: CharacterFactFormTarget };

export function CharacterFactsList({
  appearances,
  characterId,
  context,
  onSelectBook,
  unfilteredTotal,
}: CharacterFactsListProps) {
  const t = useTranslations("characters.facts");
  const tHub = useTranslations("characters.page.hub");
  const [q, setQuery] = useCharacterFactsSearch();
  const contextBookId = contextBookIdOf(context);
  const factBooks = characterFactBooksOf({ appearances, context });
  const facts = useCharacterAggregateFactsInfinite({ bookId: contextBookId, characterId, q });
  const [overlay, setOverlay] = useState<Nullable<FactsOverlay>>(null);
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  useReleaseOrphanedHistorySentinel();

  const items = (facts.data?.pages ?? []).flatMap((page) => page.items);
  const resultTotal = facts.data?.pages[0]?.totalCount ?? null;
  const createBooks = factBookChoiceOf(factBooks);
  const hasSearch = toCharacterFactsSearch(q) !== "";
  const view = toCharacterFactsView({
    facts: {
      isError: facts.isError,
      isPending: facts.isPending && (unfilteredTotal !== 0 || hasSearch),
    },
    hasSearch: hasSearch && unfilteredTotal !== 0,
    items,
  });
  const isScopeEmpty = view === "emptyScope";

  function clearSearch() {
    void setQuery(null);
    searchInputRef.current?.focus();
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
      <DetailSectionHeader
        actions={
          isScopeEmpty ? null : (
            <Button onClick={(event) => openCreate(event.currentTarget)} ref={addButtonRef}>
              <UiIcon name="plus" size={16} />
              {t("add")}
            </Button>
          )
        }
        description={
          hasSearch || resultTotal === null || resultTotal === 0
            ? null
            : t("count", { count: resultTotal })
        }
        title={tHub("factsHeading")}
      />
      <CharacterBookContextSelect
        allowsGlobal={factBooks.books.length > 1}
        books={factBooks.books}
        onChange={onSelectBook}
        selectedBookId={contextBookId}
      />
      {isScopeEmpty ? null : (
        <CollectionToolbar
          search={
            <DebouncedSearchInput
              inputRef={searchInputRef}
              key={contextBookId ?? "allBooks"}
              label={t("search.label")}
              maxLength={CHARACTER_FACT_INPUT_LIMITS.searchMax}
              onClear={clearSearch}
              onSearch={(value) => void setQuery(value)}
              placeholder={t("search.placeholder")}
              size="collection"
              value={q}
            />
          }
          variant="detail"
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
        scopeKind={context.kind}
        totalCount={resultTotal ?? items.length}
        view={view}
      />

      {overlay?.kind === "form" ? (
        <CharacterFactFormDialog
          characterId={characterId}
          fallbackFocusRef={addButtonRef}
          key={overlay.session}
          onClose={closeOverlay}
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
