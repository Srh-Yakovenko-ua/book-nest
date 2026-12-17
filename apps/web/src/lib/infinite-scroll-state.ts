export type InfiniteScrollState = "error" | "idle" | "loading" | "none";

type InfiniteScrollPagination = {
  hasNextPage: boolean | undefined;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isPlaceholderData?: boolean;
};

export function infiniteScrollStateOf({
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  isPlaceholderData = false,
}: InfiniteScrollPagination): InfiniteScrollState {
  if (isPlaceholderData) return "none";
  if (isFetchingNextPage) return "loading";
  if (isFetchNextPageError) return "error";
  return hasNextPage === true ? "idle" : "none";
}
