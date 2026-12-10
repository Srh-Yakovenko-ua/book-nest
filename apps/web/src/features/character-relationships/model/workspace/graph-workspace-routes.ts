export function getBookCharactersListPath(bookId: string): string {
  return `/books/${bookId}?tab=characters&charactersView=list`;
}

export function getBookGraphWorkspacePath(bookId: string): string {
  return `/books/${bookId}/characters/graph`;
}

export function getCharacterFamilyTreePath({
  bookId,
  characterId,
}: {
  bookId: string;
  characterId: string;
}): string {
  return `${getCharacterGraphWorkspacePath({ bookId, characterId })}&view=tree`;
}

export function getCharacterGraphWorkspacePath({
  bookId,
  characterId,
}: {
  bookId: string;
  characterId: string;
}): string {
  return `${getBookGraphWorkspacePath(bookId)}?characterId=${characterId}`;
}
