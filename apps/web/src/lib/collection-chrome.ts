type CollectionChrome = {
  showMetrics: boolean;
  showTools: boolean;
};

type CollectionChromeInput = {
  baseTotal: number | undefined;
  hasQuery: boolean;
  initialError?: boolean;
};

export function collectionChrome({
  baseTotal,
  hasQuery,
  initialError = false,
}: CollectionChromeInput): CollectionChrome {
  const isBaseEmpty = baseTotal === 0;

  return {
    showMetrics: !isBaseEmpty,
    showTools: hasQuery || (!isBaseEmpty && !initialError),
  };
}
