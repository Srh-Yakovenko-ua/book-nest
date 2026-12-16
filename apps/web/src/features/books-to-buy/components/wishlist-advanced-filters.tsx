"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { NumberRangeField } from "@/components/filters/fields/number-range-field";
import { PresenceFilterField } from "@/components/filters/fields/presence-filter-field";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { ChipGroup } from "@/components/ui/chip-group";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Multiselect } from "@/components/ui/multiselect";
import {
  AuthorFilterField,
  BookFormatFilter,
  BookTypeFilterField,
  CoverFilterField,
  GenreFilterField,
  LanguageFilterField,
  PageCountFilterField,
  PublicationYearFilterField,
  PublisherFilterField,
  TagFilterField,
  useBookFilterFacets,
} from "@/features/books";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { withCurrencySelection } from "@/lib/filters/currency-price";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";
import { isRangeValid } from "@/lib/filters/range-validation";
import { cn } from "@/lib/utils";

import type { WishlistFilterOption } from "../model/books-to-buy-derive";
import type { UseWishlistQueryResult } from "../model/use-wishlist-query";
import type { WishlistQueryState } from "../model/wishlist-query";

import { toWishlistFilterPatch, wishlistFilterValuesOf } from "../model/wishlist-filter-values";
import {
  countWishlistMoreFilters,
  isWishlistPriceEditable,
  isWishlistRangeValid,
  WISHLIST_AGE_VALUES,
  WISHLIST_BOOK_TYPE_VALUES,
  WISHLIST_CURRENCY_VALUES,
  WISHLIST_FILTER_DEFAULTS,
  WISHLIST_FORMAT_VALUES,
  WISHLIST_LANGUAGE_VALUES,
  WISHLIST_LINK_VALUES,
  WISHLIST_SERIES_PLACEMENT_VALUES,
} from "../model/wishlist-query";

const ANY_VALUE = "__any__";

type WishlistAdvancedFiltersProps = {
  activeCount: number;
  onRememberEntity: (id: string, name: string) => void;
  resolveEntityName: (id: string) => string | undefined;
  setState: UseWishlistQueryResult["setState"];
  state: WishlistQueryState;
  storeOptions: WishlistFilterOption[];
};

export function WishlistAdvancedFilters({
  activeCount,
  onRememberEntity,
  resolveEntityName,
  setState,
  state,
  storeOptions,
}: WishlistAdvancedFiltersProps) {
  const t = useTranslations("booksToBuy.filters");
  const tLink = useTranslations("booksToBuy.linkFilter");
  const filterDraft = useFilterDraft({
    committed: wishlistFilterValuesOf(state),
    defaults: WISHLIST_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => void setState(toWishlistFilterPatch(values)),
    validate: isWishlistRangeValid,
  });
  const { draft, patchDraft } = filterDraft;
  const [moreOpen, setMoreOpen] = useState(false);

  const bookFacets = useBookFilterFacets("wishlist");

  const priceHint = resolvePriceHint(draft.currency);
  const moreCount = countWishlistMoreFilters(draft);
  const yearRange = { from: draft.yearMin, to: draft.yearMax };
  const pagesRange = { from: draft.pagesMin, to: draft.pagesMax };
  const isMoreOpen = moreOpen || !isRangeValid(yearRange) || !isRangeValid(pagesRange);

  return (
    <FilterSheet
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.link")}>
        <ChipGroup
          mode="single"
          onValueChange={(value) =>
            patchDraft({ link: WISHLIST_LINK_VALUES.find((item) => item === value) ?? null })
          }
          options={[
            { label: t("linkAny"), value: ANY_VALUE },
            ...WISHLIST_LINK_VALUES.map((value) => ({ label: tLink(value), value })),
          ]}
          size="sm"
          value={draft.link ?? ANY_VALUE}
        />
      </FilterSection>

      <FilterSection title={t("sections.price")}>
        <ChipGroup
          label={t("currencyLabel")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft(
              withCurrencySelection(
                draft,
                WISHLIST_CURRENCY_VALUES.filter((value) => next.includes(value)),
              ),
            )
          }
          options={WISHLIST_CURRENCY_VALUES.map((value) => ({ label: value, value }))}
          size="sm"
          value={draft.currency}
        />
        <NumberRangeField
          disabled={!isWishlistPriceEditable(draft.currency)}
          id="wishlist-filter-price"
          maxLabel={t("range.priceMax")}
          min={0}
          minLabel={t("range.priceMin")}
          onChange={({ from, to }) => patchDraft({ priceMax: to, priceMin: from })}
          value={{ from: draft.priceMin, to: draft.priceMax }}
        />
        {priceHint === null ? null : (
          <p className="text-xs text-muted-foreground">{t(priceHint)}</p>
        )}
      </FilterSection>

      <FilterSection title={t("sections.store")} titleId="wishlist-filter-store-title">
        <Multiselect
          aria-labelledby="wishlist-filter-store-title"
          emptyText={t("storeEmpty")}
          onValueChange={(store) => patchDraft({ store })}
          options={storeOptions}
          placeholder={t("storePlaceholder")}
          searchPlaceholder={t("storeSearch")}
          value={draft.store}
        />
      </FilterSection>

      <FilterSection title={t("sections.age")}>
        <ChipGroup
          mode="multi"
          onValueChange={(next) =>
            patchDraft({ age: WISHLIST_AGE_VALUES.filter((value) => next.includes(value)) })
          }
          options={WISHLIST_AGE_VALUES.map((value) => ({ label: t(`age.${value}`), value }))}
          size="sm"
          value={draft.age}
        />
      </FilterSection>

      <FilterSection title={t("sections.seriesPlacement")}>
        <ChipGroup
          mode="multi"
          onValueChange={(next) =>
            patchDraft({
              seriesPlacement: WISHLIST_SERIES_PLACEMENT_VALUES.filter((value) =>
                next.includes(value),
              ),
            })
          }
          options={WISHLIST_SERIES_PLACEMENT_VALUES.map((value) => ({
            label: t(`seriesPlacement.${value}`),
            value,
          }))}
          size="sm"
          value={draft.seriesPlacement}
        />
      </FilterSection>

      <GenreFilterField
        label={t("sections.genre")}
        onChange={(genre) => patchDraft({ genre })}
        onRetry={bookFacets.retry}
        options={bookFacets.genreOptions}
        status={bookFacets.status}
        value={draft.genre}
      />
      <TagFilterField
        id="wishlist-filter-tag"
        label={t("sections.tag")}
        onChange={(tag) => patchDraft({ tag })}
        onRememberName={onRememberEntity}
        resolveName={resolveEntityName}
        value={draft.tag}
      />
      <AuthorFilterField
        isSearching={bookFacets.isSearching}
        label={t("sections.author")}
        onChange={(author) => patchDraft({ author })}
        onRememberName={onRememberEntity}
        onRetry={bookFacets.retry}
        onSearchChange={bookFacets.searchAuthors}
        options={bookFacets.authorOptions}
        resolveLabel={(id) => bookFacets.authorName(id) ?? resolveEntityName(id)}
        status={bookFacets.status}
        value={draft.author}
      />
      <PublisherFilterField
        id="wishlist-filter-publisher"
        label={t("sections.publisher")}
        onChange={(publisher) => patchDraft({ publisher })}
        onRememberName={onRememberEntity}
        resolveName={resolveEntityName}
        value={draft.publisher}
      />
      <BookFormatFilter
        onValueChange={(format) => patchDraft({ format })}
        options={WISHLIST_FORMAT_VALUES}
        value={draft.format}
      />
      <LanguageFilterField
        label={t("sections.language")}
        onChange={(language) => patchDraft({ language })}
        options={WISHLIST_LANGUAGE_VALUES}
        value={draft.language}
      />

      <Collapsible onOpenChange={setMoreOpen} open={isMoreOpen}>
        <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border px-3 py-2.5 text-[0.8125rem] font-semibold text-ink transition-colors outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:min-h-11">
          <span className="flex items-center gap-2">
            {t("more")}
            {moreCount > 0 ? <Badge variant="secondary">{moreCount}</Badge> : null}
          </span>
          <UiIcon
            className={cn("transition-transform", isMoreOpen && "rotate-180")}
            name="chevron-down"
            size={16}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-6 pt-6">
          <BookTypeFilterField
            label={t("sections.bookType")}
            onChange={(bookType) => patchDraft({ bookType })}
            options={WISHLIST_BOOK_TYPE_VALUES}
            value={draft.bookType}
          />
          <PublicationYearFilterField
            label={t("sections.year")}
            onChange={({ from, to }) => {
              setMoreOpen(true);
              patchDraft({ yearMax: to, yearMin: from });
            }}
            value={yearRange}
          />
          <PageCountFilterField
            label={t("sections.pages")}
            onChange={({ from, to }) => {
              setMoreOpen(true);
              patchDraft({ pagesMax: to, pagesMin: from });
            }}
            value={pagesRange}
          />
          <CoverFilterField
            label={t("sections.cover")}
            onChange={(hasCover) => patchDraft({ hasCover })}
            value={draft.hasCover}
          />
          <FilterSection title={t("sections.favorite")}>
            <PresenceFilterField
              labels={{
                any: t("favorite.all"),
                no: t("favorite.without"),
                yes: t("favorite.only"),
              }}
              onChange={(isFavorite) => patchDraft({ isFavorite })}
              value={draft.isFavorite}
            />
          </FilterSection>
        </CollapsibleContent>
      </Collapsible>
    </FilterSheet>
  );
}

function resolvePriceHint(currency: string[]): Nullable<"priceOneCurrency" | "pricePickCurrency"> {
  if (currency.length === 0) return "pricePickCurrency";
  if (currency.length > 1) return "priceOneCurrency";
  return null;
}
