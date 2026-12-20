import { createSerializer } from "nuqs";

import { libraryQueryParsers } from "@/features/books";

export function buildPublisherBooksHref(publisherId: string) {
  return createSerializer(libraryQueryParsers)("/books", { publisher: [publisherId] });
}
