import type { BookListView, EditBookGuardKey, Nullable } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import { useGenres } from "@/features/genres";
import { formatDate } from "@/lib/format";

import type { BookEditValues } from "../model/book-edit-patch";
import type { BookFormInitialState } from "../model/book-view-to-form";

import { useListNames, useListsSearch } from "../api/use-lists-search";
import {
  ownershipUsesDelivery,
  ownershipUsesLoan,
  ownershipUsesPurchase,
  readingProgressFieldsFor,
} from "../model/book-status-fields";
import { createBookFormDefaults } from "../model/create-book-form";
import { QUEUE_PRIORITY_REASON_LABEL_KEYS } from "../model/queue-priority";

export type BookEditSnapshot = Pick<
  BookFormInitialState,
  "authorSelections" | "loanContactSelection" | "publisherSelection" | "seriesSelection"
> & { values: BookEditValues };

type LabelledValue = { label: string; value: Nullable<number | string> | undefined };

export function useBookEditGroupText({
  bookLists,
  selectedListIds,
}: {
  bookLists: readonly Pick<BookListView, "id" | "name">[];
  selectedListIds: readonly string[];
}) {
  const t = useTranslations("books");
  const locale = useLocale();
  const genres = useGenres();
  const { data: searchedLists = [], isPending: areListsPending } = useListsSearch("");

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const knownListNames = new Map(
    [...searchedLists, ...bookLists].map((list) => [list.id, list.name] as const),
  );
  const listNames = useListNames(
    areListsPending ? [] : selectedListIds.filter((id) => !knownListNames.has(id)),
  );

  const groupLabels = {
    ageCategory: t("classification.ageCategory"),
    authors: t("fields.author"),
    cover: t("cover.title"),
    dedication: t("editionDetails.fields.dedication"),
    description: t("fields.description"),
    favorite: t("organization.favorite"),
    formats: t("format.title"),
    genres: t("classification.genres"),
    illustrator: t("editionDetails.fields.illustrator"),
    isbn: t("editionDetails.fields.isbn"),
    language: t("classification.language"),
    lists: t("organization.lists"),
    originalTitle: t("editionDetails.fields.originalTitle"),
    ownership: t("ownershipStatus.title"),
    publicationYear: t("editionDetails.fields.publicationYear"),
    publisher: t("fields.publisher"),
    queue: t("organization.queue"),
    reading: t("readingStatus.title"),
    seriesPlacement: t("bookType.title"),
    tags: t("classification.tags"),
    title: t("fields.title"),
    translator: t("editionDetails.fields.translator"),
  } satisfies Record<EditBookGuardKey, string>;

  function dateText(iso: Nullable<string> | undefined): Nullable<string> {
    return iso === undefined || iso === null || iso === "" ? null : formatDate(iso, locale);
  }

  function groupText({
    guardKey,
    snapshot,
  }: {
    guardKey: EditBookGuardKey;
    snapshot: BookEditSnapshot;
  }): Nullable<string> {
    const { values } = snapshot;
    switch (guardKey) {
      case "ageCategory":
        return t(
          `classification.ageCategoryLabels.${values.ageCategory ?? createBookFormDefaults.ageCategory}`,
        );
      case "authors":
        return joined(snapshot.authorSelections.map((author) => author.name));
      case "cover":
        return null;
      case "dedication":
      case "description":
      case "illustrator":
      case "isbn":
      case "originalTitle":
      case "title":
      case "translator":
        return plain(values[guardKey]);
      case "favorite":
        return values.isFavorite === true ? t("editConflict.yes") : t("editConflict.no");
      case "formats":
        return joined((values.formats ?? []).map((format) => t(`format.options.${format}`)));
      case "genres":
        return joinedNames((values.genres ?? []).map((key) => genreNameByKey.get(key)));
      case "language":
        return t(
          `classification.languageLabels.${values.language ?? createBookFormDefaults.language}`,
        );
      case "lists":
        return joinedNames([
          ...(values.listIds ?? []).map(
            (id) => knownListNames.get(id) ?? listNames.get(id) ?? undefined,
          ),
          ...(values.newLists ?? []).map((list) => list.name),
        ]);
      case "ownership":
        return ownershipText(snapshot);
      case "publicationYear":
        return plain(values.publicationYear);
      case "publisher":
        return plain(snapshot.publisherSelection?.name);
      case "queue":
        return queueText(values);
      case "reading":
        return readingText(values);
      case "seriesPlacement":
        return seriesText(snapshot);
      case "tags":
        return joined(values.tags ?? []);
    }
  }

  function joined(names: readonly string[]): string {
    return plain(names.join(", "));
  }

  function joinedNames(names: readonly (string | undefined)[]): Nullable<string> {
    const known = names.filter((name) => name !== undefined);
    return known.length === names.length ? joined(known) : null;
  }

  function ownershipText({ loanContactSelection, values }: BookEditSnapshot): string {
    const status = values.ownershipStatus ?? createBookFormDefaults.ownershipStatus;
    const statusText = t(`ownershipStatus.options.${status}`);
    const noteLabel = t("ownershipStatus.fields.note");

    if (ownershipUsesPurchase(status)) {
      const purchase = values.purchaseInfo;
      return summary({
        details: [
          { label: t("purchaseInfo.fields.storeName"), value: purchase?.storeName },
          { label: t("purchaseInfo.fields.storeUrl"), value: purchase?.storeUrl },
          {
            label: t("purchaseInfo.fields.expectedPrice"),
            value: priceText({ currency: purchase?.currency, price: purchase?.expectedPrice }),
          },
        ],
        heading: statusText,
      });
    }

    if (ownershipUsesDelivery(status)) {
      const delivery = values.deliveryInfo;
      return summary({
        details: [
          { label: t("deliveryInfo.fields.storeName"), value: delivery?.storeName },
          { label: t("deliveryInfo.fields.orderNumber"), value: delivery?.orderNumber },
          { label: t("deliveryInfo.fields.orderDate"), value: dateText(delivery?.orderDate) },
          {
            label: t("deliveryInfo.fields.price"),
            value: priceText({ currency: delivery?.currency, price: delivery?.price }),
          },
          {
            label: t("deliveryInfo.fields.deliveryStatus"),
            value:
              delivery?.deliveryStatus === undefined
                ? null
                : t(`deliveryStatus.labels.${delivery.deliveryStatus}`),
          },
          { label: t("deliveryInfo.fields.deliveryService"), value: delivery?.deliveryService },
          {
            label: t("deliveryInfo.fields.expectedDeliveryDate"),
            value: dateText(delivery?.expectedDeliveryDate),
          },
          { label: t("deliveryInfo.fields.trackingNumber"), value: delivery?.trackingNumber },
          { label: t("deliveryInfo.fields.trackingUrl"), value: delivery?.trackingUrl },
          { label: noteLabel, value: delivery?.note },
        ],
        heading: statusText,
      });
    }

    if (ownershipUsesLoan(status)) {
      const loan = values.loanInfo;
      return summary({
        details: [
          { label: t("loanInfo.fields.personName"), value: loanContactSelection?.name },
          { label: t("loanInfo.fields.loanDate"), value: dateText(loan?.loanDate) },
          {
            label: t("loanInfo.fields.expectedReturnDate"),
            value: dateText(loan?.expectedReturnDate),
          },
          { label: noteLabel, value: loan?.note },
        ],
        heading: statusText,
      });
    }

    return statusText;
  }

  function plain(value: Nullable<number | string> | undefined): string {
    const text = value === undefined || value === null ? "" : String(value).trim();
    return text.length === 0 ? t("editConflict.emptyValue") : text;
  }

  function queueText(values: BookEditValues): string {
    if (values.addToReadingQueue !== true) return t("editConflict.no");
    const { queuePriority, queuePriorityReason } = values;
    return summary({
      details: [
        {
          label: t("organization.priority.title"),
          value:
            queuePriority === undefined ? null : t(`organization.priority.${queuePriority}.label`),
        },
        {
          label: t("organization.priority.reason.label"),
          value:
            queuePriorityReason === undefined || queuePriorityReason === null
              ? null
              : t(
                  `organization.priority.reason.options.${QUEUE_PRIORITY_REASON_LABEL_KEYS[queuePriorityReason]}`,
                ),
        },
        {
          label: t("organization.priority.customReason.label"),
          value: values.queuePriorityReasonCustomText,
        },
        {
          label: t("organization.priority.targetDate.label"),
          value: dateText(values.queuePriorityTargetDate),
        },
      ],
      heading: t("editConflict.yes"),
    });
  }

  function readingText(values: BookEditValues): string {
    const status = values.readingStatus ?? createBookFormDefaults.readingStatus;
    const progress = values.readingProgress;
    const progressText = {
      abandonedAt: dateText(progress?.abandonedAt),
      currentPage: progress?.currentPage,
      finishedAt: dateText(progress?.finishedAt),
      impression: progress?.impression,
      note: progress?.note,
      pausedAt: dateText(progress?.pausedAt),
      rating: progress?.rating,
      startedAt: dateText(progress?.startedAt),
    };
    return summary({
      details: [
        ...readingProgressFieldsFor(status).map((field) => ({
          label: t(`readingStatus.fields.${field}`),
          value: progressText[field],
        })),
        { label: t("editionDetails.fields.pagesCount"), value: values.pagesCount },
      ],
      heading: t(`readingStatus.options.${status}`),
    });
  }

  function seriesText({ seriesSelection, values }: BookEditSnapshot): string {
    if (values.bookType !== "series_part") return t("bookType.options.solo");
    return summary({
      details: [{ label: t("bookType.partNumber"), value: values.partNumber }],
      heading: plain(seriesSelection?.name),
    });
  }

  return { groupLabel: (guardKey: EditBookGuardKey) => groupLabels[guardKey], groupText };
}

function priceText({
  currency,
  price,
}: {
  currency: Nullable<string> | undefined;
  price: Nullable<number> | undefined;
}): Nullable<string> {
  if (price === undefined || price === null) return null;
  return currency === undefined || currency === null ? String(price) : `${price} ${currency}`;
}

function summary({
  details,
  heading,
}: {
  details: readonly LabelledValue[];
  heading: string;
}): string {
  const lines = details.flatMap(({ label, value }) =>
    value === undefined || value === null || value === "" ? [] : [`${label}: ${value}`],
  );
  return [heading, ...lines].join("\n");
}
