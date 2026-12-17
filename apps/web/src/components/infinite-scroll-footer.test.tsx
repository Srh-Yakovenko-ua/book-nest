import { describe, expect, it, vi } from "vitest";

import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { mockIntersectionObserver, renderWithProviders, screen, userEvent } from "@/test-utils";

import { InfiniteScrollFooter } from "./infinite-scroll-footer";

const LABELS = {
  allShown: "Показано всі жанри",
  error: "Не вдалося завантажити ще",
  retry: "Спробувати ще раз",
} as const;

const viewport = mockIntersectionObserver();

function renderFooter(state: InfiniteScrollState, allShownLabel?: string) {
  const onLoadMore = vi.fn();
  const view = renderWithProviders(
    <InfiniteScrollFooter
      {...(allShownLabel === undefined ? {} : { allShownLabel })}
      errorLabel={LABELS.error}
      onLoadMore={onLoadMore}
      state={state}
    />,
  );

  return { ...view, onLoadMore };
}

describe("InfiniteScrollFooter", () => {
  it("renders nothing when there is no next page", () => {
    renderFooter("none");

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders the all-shown label when there is no next page", () => {
    renderFooter("none", LABELS.allShown);

    expect(screen.getByText(LABELS.allShown)).toBeInTheDocument();
  });

  it("loads more once when the idle sentinel enters the viewport", () => {
    const { onLoadMore } = renderFooter("idle");

    viewport.enterViewport();

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("does not load more while a page is already loading", () => {
    const { onLoadMore } = renderFooter("loading");

    viewport.enterViewport();

    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("loads the next page again when loading settles while the sentinel stays visible", () => {
    const { onLoadMore, rerender } = renderFooter("loading");

    viewport.enterViewport();
    expect(onLoadMore).not.toHaveBeenCalled();

    rerender(
      <InfiniteScrollFooter errorLabel={LABELS.error} onLoadMore={onLoadMore} state="idle" />,
    );

    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(
      <InfiniteScrollFooter errorLabel={LABELS.error} onLoadMore={onLoadMore} state="loading" />,
    );
    rerender(
      <InfiniteScrollFooter errorLabel={LABELS.error} onLoadMore={onLoadMore} state="idle" />,
    );

    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it("does not load another page when the loaded page pushes the sentinel out of view before the browser reports it", () => {
    const { onLoadMore, rerender } = renderFooter("idle");

    viewport.enterViewport();
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(
      <InfiniteScrollFooter errorLabel={LABELS.error} onLoadMore={onLoadMore} state="loading" />,
    );
    viewport.leaveViewportWithoutNotifying();
    rerender(
      <InfiniteScrollFooter errorLabel={LABELS.error} onLoadMore={onLoadMore} state="idle" />,
    );

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("retries from the error state", async () => {
    const user = userEvent.setup();
    const { onLoadMore } = renderFooter("error");

    expect(screen.getByRole("alert")).toHaveTextContent(LABELS.error);

    await user.click(screen.getByRole("button"));

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("moves focus to the retry button when a page fails", () => {
    renderFooter("error");

    expect(screen.getByRole("button")).toHaveFocus();
  });

  it("leaves focus where it was when the caller opts out of the error focus", () => {
    renderWithProviders(
      <InfiniteScrollFooter
        errorFocus="none"
        errorLabel={LABELS.error}
        onLoadMore={vi.fn()}
        state="error"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(LABELS.error);
    expect(screen.getByRole("button")).not.toHaveFocus();
  });

  it("keeps the idle footer when auto-load is off", () => {
    renderWithProviders(
      <InfiniteScrollFooter
        autoLoad={false}
        errorLabel={LABELS.error}
        onLoadMore={vi.fn()}
        state="idle"
      />,
    );

    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("does not load more when the sentinel enters the viewport while auto-load is off", () => {
    const onLoadMore = vi.fn();
    renderWithProviders(
      <InfiniteScrollFooter
        autoLoad={false}
        errorLabel={LABELS.error}
        onLoadMore={onLoadMore}
        state="idle"
      />,
    );

    viewport.enterViewport();

    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("loads more once auto-load turns back on while the sentinel stays visible", () => {
    const onLoadMore = vi.fn();
    const { rerender } = renderWithProviders(
      <InfiniteScrollFooter
        autoLoad={false}
        errorLabel={LABELS.error}
        onLoadMore={onLoadMore}
        state="idle"
      />,
    );

    viewport.enterViewport();
    rerender(
      <InfiniteScrollFooter
        autoLoad
        errorLabel={LABELS.error}
        onLoadMore={onLoadMore}
        state="idle"
      />,
    );

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("still retries from the error state while auto-load is off", async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    renderWithProviders(
      <InfiniteScrollFooter
        autoLoad={false}
        errorLabel={LABELS.error}
        onLoadMore={onLoadMore}
        state="error"
      />,
    );

    await user.click(screen.getByRole("button"));

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
