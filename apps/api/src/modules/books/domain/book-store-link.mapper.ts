import type { BookStoreLinkView, DeletedBookStoreLinkView } from "@app/shared";

import { CurrencySchema } from "@app/shared";

import type { BookStoreLinkModel } from "../../../generated/prisma/models.js";

export function toBookStoreLinkView(link: BookStoreLinkModel): BookStoreLinkView {
  return {
    bookId: link.bookId,
    createdAt: link.createdAt.toISOString(),
    currency: link.currency === null ? null : CurrencySchema.parse(link.currency),
    id: link.id,
    price: link.price === null ? null : link.price.toNumber(),
    storeName: link.storeName,
    updatedAt: link.updatedAt.toISOString(),
    url: link.url,
  };
}

export function toDeletedBookStoreLinkView({
  generation,
  link,
}: {
  generation: number;
  link: BookStoreLinkModel;
}): DeletedBookStoreLinkView {
  const view = toBookStoreLinkView(link);
  return {
    bookId: view.bookId,
    generation,
    linkId: view.id,
    payload: {
      currency: view.currency,
      price: view.price,
      storeName: view.storeName,
      url: view.url,
    },
  };
}
