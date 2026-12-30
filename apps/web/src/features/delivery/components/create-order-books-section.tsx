"use client";

import type { Currency } from "@app/shared";
import type { Dispatch } from "react";

import { useTranslations } from "next-intl";

import { BookThumb } from "@/components/book-thumb";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";

import {
  type CreateBookOrderDraftAction,
  type FinancialMode,
  hasCompleteItemPrices,
  type OrderBookDraft,
} from "../model/create-book-order-draft";
import { DRAFT_ERROR_KEY, type DraftErrors } from "../model/create-order-issues";
import { fieldErrorId, FormSection, invalidProps } from "./order-dialog-parts";

export const BOOKS_FIELD_ID = {
  add: "order-books",
  itemPrices: "order-item-prices",
  price: (bookId: string) => `order-book-price-${bookId}`,
} as const;

export function CreateOrderBooksSection({
  books,
  currency,
  dispatch,
  errors,
  financialMode,
  onOpenPicker,
}: {
  books: OrderBookDraft[];
  currency: Currency;
  dispatch: Dispatch<CreateBookOrderDraftAction>;
  errors: DraftErrors;
  financialMode: FinancialMode;
  onOpenPicker: () => void;
}) {
  const t = useTranslations("delivery.createOrder");
  const booksError = errors[DRAFT_ERROR_KEY.books];
  const itemPricesError =
    financialMode === "items" ? errors[DRAFT_ERROR_KEY.itemPrices] : undefined;
  const hasEveryPrice = hasCompleteItemPrices(books);

  function priceInvalidProps({ book, price }: OrderBookDraft) {
    const own = errors[DRAFT_ERROR_KEY.bookPrice(book.id)];
    if (own !== undefined) return invalidProps({ error: own, id: BOOKS_FIELD_ID.price(book.id) });
    const isBlamed = hasEveryPrice || price.trim() === "";
    return invalidProps({
      error: isBlamed ? itemPricesError : undefined,
      id: BOOKS_FIELD_ID.itemPrices,
    });
  }

  return (
    <FormSection description={t("books.description")} icon="book" title={t("books.title")}>
      <div className="flex flex-col gap-3">
        {books.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {books.map((entry) => (
              <li
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 sm:flex-nowrap"
                key={entry.book.id}
              >
                <BookThumb book={entry.book} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{entry.book.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {entry.book.authors.map((author) => author.name).join(", ")}
                  </p>
                </div>
                {financialMode === "items" ? (
                  <div className="order-last ml-12 flex flex-col gap-1 sm:order-none sm:ml-0">
                    <div className="flex items-center gap-2">
                      <Input
                        {...priceInvalidProps(entry)}
                        aria-label={t("books.priceFor", { title: entry.book.title })}
                        aria-required
                        className="w-20"
                        id={BOOKS_FIELD_ID.price(entry.book.id)}
                        inputMode="decimal"
                        min="0"
                        onChange={(event) =>
                          dispatch({
                            bookId: entry.book.id,
                            price: event.target.value,
                            type: "bookPriceChanged",
                          })
                        }
                        onKeyDown={blockNegativeNumberKeys}
                        onPaste={blockNegativeNumberPaste}
                        placeholder={t("books.price")}
                        type="number"
                        value={entry.price}
                      />
                      <span className="text-sm text-muted-foreground">{currency}</span>
                    </div>
                    <FieldError
                      error={{ message: errors[DRAFT_ERROR_KEY.bookPrice(entry.book.id)] }}
                      id={fieldErrorId(BOOKS_FIELD_ID.price(entry.book.id))}
                    />
                  </div>
                ) : null}
                <Button
                  aria-label={t("books.remove", { title: entry.book.title })}
                  onClick={() => dispatch({ bookId: entry.book.id, type: "bookRemoved" })}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  <UiIcon name="trash" size={16} />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <FieldError
          error={{ message: itemPricesError }}
          id={fieldErrorId(BOOKS_FIELD_ID.itemPrices)}
        />
        <Button
          size="card"
          {...invalidProps({ error: booksError, id: BOOKS_FIELD_ID.add })}
          className="self-start"
          id={BOOKS_FIELD_ID.add}
          onClick={onOpenPicker}
          type="button"
          variant="outline"
        >
          <UiIcon name="plus" size={16} />
          {t("books.add")}
        </Button>
        <FieldError error={{ message: booksError }} id={fieldErrorId(BOOKS_FIELD_ID.add)} />
      </div>
    </FormSection>
  );
}
