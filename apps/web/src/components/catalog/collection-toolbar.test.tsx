import type { Nullable } from "@app/shared";

import { useRef } from "react";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { CollectionToolbar } from "./collection-toolbar";
import { CollectionToolbarSkeleton } from "./collection-toolbar-skeleton";

const LOADING = messages.common.collection.results.loading;

const PAGE_HEADING = "Книги";

function EmptyControl() {
  return null;
}

function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function PageWithToolbar({
  hasFallback = true,
  showsToolbar,
}: {
  hasFallback?: boolean;
  showsToolbar: boolean;
}) {
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);

  return (
    <>
      <h2 ref={headingRef} tabIndex={-1}>
        {PAGE_HEADING}
      </h2>
      <button type="button">outside</button>
      {showsToolbar ? (
        <CollectionToolbar
          focusFallbackRef={hasFallback ? headingRef : undefined}
          search={<button type="button">search</button>}
          variant="full"
        />
      ) : null}
    </>
  );
}

function toolbarSlot(name: string) {
  return toolbarSlotElements().find((slot) => slot.getAttribute("data-toolbar-slot") === name);
}

function toolbarSlotElements(): HTMLElement[] {
  const elements = screen.getAllByRole("generic");
  return elements.filter((element) => element.hasAttribute("data-toolbar-slot"));
}

function toolbarSlots(): string[] {
  return toolbarSlotElements().map((slot) => slot.getAttribute("data-toolbar-slot") ?? "");
}

describe("CollectionToolbar", () => {
  it("lays the controls out as search, sort, filters, actions, view, quick, active, results", () => {
    renderWithProviders(
      <CollectionToolbar
        actions={<button type="button">actions</button>}
        activeFilters={<button type="button">active filters</button>}
        filters={<button type="button">filters</button>}
        quickFilters={<button type="button">quick filters</button>}
        results={<button type="button">results</button>}
        search={<button type="button">search</button>}
        sort={<button type="button">sort</button>}
        variant="full"
        view={<button type="button">view</button>}
      />,
    );

    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "search",
      "sort",
      "filters",
      "actions",
      "view",
      "quick filters",
      "active filters",
      "results",
    ]);
  });

  it("renders a wrapper only for the slots it is given", () => {
    renderWithProviders(
      <CollectionToolbar
        results={<p>results</p>}
        search={<p>search</p>}
        variant="detail"
        view={<p>view</p>}
      />,
    );

    expect(toolbarSlots()).toEqual(["search", "view", "results"]);
  });

  it("leaves an empty, self-hiding wrapper for a control that renders nothing", () => {
    renderWithProviders(
      <CollectionToolbar search={<p>search</p>} sort={<EmptyControl />} variant="full" />,
    );

    const sortSlot = toolbarSlot("sort");
    expect(sortSlot).toBeEmptyDOMElement();
    expect(sortSlot).toHaveClass("empty:hidden");
  });
});

describe("CollectionToolbar focus on removal", () => {
  it("hands focus to the fallback when it disappears while holding focus", async () => {
    const view = renderWithProviders(<PageWithToolbar showsToolbar />);

    await userEvent.click(screen.getByRole("button", { name: "search" }));
    view.rerender(<PageWithToolbar showsToolbar={false} />);

    await waitFor(() => expect(screen.getByRole("heading", { name: PAGE_HEADING })).toHaveFocus());
  });

  it("leaves focus that sits outside it where it was", async () => {
    const view = renderWithProviders(<PageWithToolbar showsToolbar />);
    const outside = screen.getByRole("button", { name: "outside" });

    await userEvent.click(outside);
    view.rerender(<PageWithToolbar showsToolbar={false} />);
    await nextFrame();

    expect(outside).toHaveFocus();
  });

  it("leaves focus on the page when it disappears while holding focus with no fallback", async () => {
    const view = renderWithProviders(<PageWithToolbar hasFallback={false} showsToolbar />);

    await userEvent.click(screen.getByRole("button", { name: "search" }));
    view.rerender(<PageWithToolbar hasFallback={false} showsToolbar={false} />);
    await nextFrame();

    expect(document.body).toHaveFocus();
  });
});

describe("CollectionToolbarSkeleton", () => {
  it("draws only the slots it is given, with no quick filter placeholders by default", () => {
    renderWithProviders(<CollectionToolbarSkeleton filters results search sort variant="full" />);

    expect(toolbarSlots()).toEqual(["search", "sort", "filters", "results"]);
  });

  it("draws no quick filter row for zero chips", () => {
    renderWithProviders(<CollectionToolbarSkeleton quickFilters={0} search variant="full" />);

    expect(toolbarSlots()).toEqual(["search", "results"]);
  });

  it("draws a quick filter row when it is given a chip count", () => {
    renderWithProviders(<CollectionToolbarSkeleton quickFilters={4} search variant="full" />);

    expect(toolbarSlots()).toEqual(["search", "quick-filters", "results"]);
  });

  it("offers nothing to focus", async () => {
    renderWithProviders(
      <CollectionToolbarSkeleton
        actions={2}
        filters
        quickFilters={4}
        results
        search
        sort
        variant="full"
        view
      />,
    );

    await userEvent.tab();

    expect(document.body).toHaveFocus();
  });

  it("announces the load through exactly one status", () => {
    renderWithProviders(
      <CollectionToolbarSkeleton
        actions={2}
        filters
        quickFilters={4}
        results
        search
        sort
        variant="full"
        view
      />,
    );

    expect(screen.getAllByRole("status").map((status) => status.textContent)).toEqual([LOADING]);
  });
});
