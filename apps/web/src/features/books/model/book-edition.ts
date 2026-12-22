import type { BookView } from "@app/shared";

export function booksSharingIdentity(books: readonly BookView[]): ReadonlySet<string> {
  const idsByIdentity = new Map<string, Set<string>>();

  for (const book of books) {
    const identity = bookIdentity(book);
    const ids = idsByIdentity.get(identity) ?? new Set<string>();
    ids.add(book.id);
    idsByIdentity.set(identity, ids);
  }

  const sharedIds = [...idsByIdentity.values()].filter((ids) => ids.size > 1);
  return new Set(sharedIds.flatMap((ids) => [...ids]));
}

function bookIdentity(book: BookView): string {
  return JSON.stringify([
    normalized(book.title),
    ...book.authors.map((author) => normalized(author.name)).sort(),
  ]);
}

function normalized(text: string): string {
  return text.trim().toLocaleLowerCase();
}
