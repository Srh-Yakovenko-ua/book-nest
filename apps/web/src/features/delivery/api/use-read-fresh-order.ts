import type { BookOrderView, Nullable } from "@app/shared";

import { LIST_PAGE_SIZE_MAX, PaginatedBookOrderItemRowsSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { useReadFreshBook } from "@/features/books/api/use-book";
import { deliveryReadControllerInTransitList } from "@/shared/api/generated/endpoints/delivery-read/delivery-read";

import { bookOrderQueryOptions } from "./use-book-order";

export function useReadActiveOrderOfBook() {
  const readFreshBook = useReadFreshBook();
  const readFreshOrder = useReadFreshOrder();

  return async (bookId: string): Promise<Nullable<BookOrderView>> => {
    const { active } = (await readFreshBook(bookId)).delivery;
    if (active === null) return null;
    const { items } = PaginatedBookOrderItemRowsSchema.parse(
      await deliveryReadControllerInTransitList({
        pageSize: LIST_PAGE_SIZE_MAX,
        sort: "newest_orders",
        ...(active.storeName === null ? {} : { store: [active.storeName] }),
      }),
    );
    const row = items.find(({ id }) => id === active.id);
    if (row === undefined) throw new Error("The order of the book is not on the first page");
    return readFreshOrder(row.order.id);
  };
}

export function useReadFreshOrder() {
  const queryClient = useQueryClient();

  return (orderId: string): Promise<BookOrderView> =>
    queryClient.fetchQuery({ ...bookOrderQueryOptions(orderId), staleTime: 0 });
}
