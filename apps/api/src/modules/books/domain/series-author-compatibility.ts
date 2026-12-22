export function areSeriesAuthorsCompatible({
  bookAuthorIds,
  seriesAuthorIds,
}: {
  bookAuthorIds: readonly string[];
  seriesAuthorIds: readonly string[];
}): boolean {
  return seriesAuthorIds.length === 0 || hasSameAuthors(bookAuthorIds, seriesAuthorIds);
}

export function hasSameAuthors(first: readonly string[], second: readonly string[]): boolean {
  const firstIds = new Set(first);
  const secondIds = new Set(second);
  return firstIds.size === secondIds.size && [...firstIds].every((id) => secondIds.has(id));
}
