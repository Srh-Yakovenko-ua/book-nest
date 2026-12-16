import "@testing-library/jest-dom/vitest";

import type { ComponentProps } from "react";

import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { render, renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { DebouncedSearchInput } from "./debounced-search-input";

const CLEAR_LABEL = "Очистити пошук";
const DEFAULT_CLEAR_LABEL = messages.common.collection.search.clear;
const LABEL = "Пошук цитат";

const SEARCH_RULES = {
  minOne: () => true,
  pageNumber: (value: string) => value.length !== 1 || /^\d$/.test(value),
};

function activeQuery(): string {
  return screen.getByRole("status").textContent ?? "";
}

function searchBox({
  onSearch,
  ...props
}: Partial<ComponentProps<typeof DebouncedSearchInput>> & {
  onSearch: (value: string) => void;
}) {
  return (
    <DebouncedSearchInput
      label={LABEL}
      onClear={vi.fn()}
      onSearch={onSearch}
      placeholder="Пошук"
      value=""
      {...props}
    />
  );
}

function searchBoxCalling(onSearch: (value: string) => void) {
  return (
    <DebouncedSearchInput
      clearLabel={CLEAR_LABEL}
      label={LABEL}
      onClear={vi.fn()}
      onSearch={onSearch}
      placeholder="Пошук"
      value=""
    />
  );
}

function SearchHarness({
  isCommittable,
  onQuery,
}: {
  isCommittable?: (value: string) => boolean;
  onQuery: (value: string) => void;
}) {
  const [query, setQuery] = useState("");

  function handleSearch(next: string) {
    setQuery(next);
    onQuery(next);
  }

  return (
    <>
      <DebouncedSearchInput
        clearLabel={CLEAR_LABEL}
        {...(isCommittable === undefined ? {} : { isCommittable })}
        label={LABEL}
        onClear={() => handleSearch("")}
        onSearch={handleSearch}
        placeholder="Пошук"
        value={query}
      />
      <output>{query}</output>
    </>
  );
}

function searchInput(): HTMLElement {
  return screen.getByRole("textbox", { name: LABEL });
}

describe("DebouncedSearchInput", () => {
  it("searches once the draft is long enough", async () => {
    const onQuery = vi.fn();
    render(<SearchHarness onQuery={onQuery} />);

    await userEvent.type(searchInput(), "книга");

    await waitFor(() => expect(onQuery).toHaveBeenCalledWith("книга"));
    expect(activeQuery()).toBe("книга");
  });

  it("stays quiet while the draft is a single character", async () => {
    const onQuery = vi.fn();
    render(<SearchHarness onQuery={onQuery} />);

    await userEvent.type(searchInput(), "к");

    await waitFor(() => expect(searchInput()).toHaveValue("к"));
    expect(onQuery).not.toHaveBeenCalled();
    expect(activeQuery()).toBe("");
  });

  it("drops the previous search when the draft shrinks to a single character", async () => {
    const onQuery = vi.fn();
    render(<SearchHarness onQuery={onQuery} />);

    await userEvent.type(searchInput(), "книга");
    await waitFor(() => expect(activeQuery()).toBe("книга"));

    await userEvent.type(searchInput(), "{Backspace}{Backspace}{Backspace}{Backspace}");

    await waitFor(() => expect(activeQuery()).toBe(""));
    expect(onQuery).toHaveBeenLastCalledWith("");
    expect(searchInput()).toHaveValue("к");
  });

  it("searches again as soon as the draft grows back", async () => {
    const onQuery = vi.fn();
    render(<SearchHarness onQuery={onQuery} />);

    await userEvent.type(searchInput(), "книга");
    await waitFor(() => expect(activeQuery()).toBe("книга"));
    await userEvent.type(searchInput(), "{Backspace}{Backspace}{Backspace}{Backspace}");
    await waitFor(() => expect(activeQuery()).toBe(""));

    await userEvent.type(searchInput(), "іт");

    await waitFor(() => expect(activeQuery()).toBe("кіт"));
  });

  it("clears both the draft and the search from the clear button", async () => {
    const onQuery = vi.fn();
    render(<SearchHarness onQuery={onQuery} />);

    await userEvent.type(searchInput(), "книга");
    await waitFor(() => expect(activeQuery()).toBe("книга"));

    await userEvent.click(screen.getByRole("button", { name: CLEAR_LABEL }));

    expect(searchInput()).toHaveValue("");
    expect(searchInput()).toHaveFocus();
    expect(activeQuery()).toBe("");
  });

  it("lets a feature search from the very first character", async () => {
    const onQuery = vi.fn();
    render(<SearchHarness isCommittable={() => true} onQuery={onQuery} />);

    await userEvent.type(searchInput(), "к");

    await waitFor(() => expect(activeQuery()).toBe("к"));
  });
});

describe("DebouncedSearchInput handler swap", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("hands the debounced search to the handler of the latest render", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderWithProviders(searchBoxCalling(first));

    await user.type(searchInput(), "dune");
    rerender(searchBoxCalling(second));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(second).toHaveBeenCalledWith("dune");
    expect(first).not.toHaveBeenCalled();
  });
});

describe("DebouncedSearchInput commit timing", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sends the query once, 300 ms after the last keystroke", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    renderWithProviders(searchBox({ onSearch }));

    await user.type(searchInput(), "dune");
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(onSearch).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(onSearch.mock.calls).toEqual([["dune"]]);
  });

  it("trims the query and collapses the whitespace inside it", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    renderWithProviders(searchBox({ onSearch }));

    await user.type(searchInput(), "  the   dark tower  ");
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(onSearch.mock.calls).toEqual([["the dark tower"]]);
  });

  it.each([
    { isCommittable: undefined, rule: "default", sent: [], typed: "a" },
    { isCommittable: undefined, rule: "default", sent: ["ab"], typed: "ab" },
    { isCommittable: SEARCH_RULES.pageNumber, rule: "page number", sent: ["7"], typed: "7" },
    { isCommittable: SEARCH_RULES.pageNumber, rule: "page number", sent: [], typed: "a" },
    { isCommittable: SEARCH_RULES.minOne, rule: "one character", sent: ["a"], typed: "a" },
  ])("$rule rule: «$typed» sends $sent", async ({ isCommittable, sent, typed }) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    renderWithProviders(searchBox({ isCommittable, onSearch }));

    await user.type(searchInput(), typed);
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(onSearch.mock.calls.flat()).toEqual(sent);
  });

  it("clears the applied query only after the debounce once the draft shrinks to one character", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    renderWithProviders(searchBox({ onSearch }));
    await user.type(searchInput(), "ab");
    await act(() => vi.advanceTimersByTimeAsync(300));

    await user.type(searchInput(), "{Backspace}");
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(onSearch.mock.calls).toEqual([["ab"]]);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(onSearch.mock.calls).toEqual([["ab"], [""]]);
  });

  it("empties the field at once through onClear and keeps the focus in it", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onClear = vi.fn();
    renderWithProviders(searchBox({ onClear, onSearch: vi.fn() }));
    await user.type(searchInput(), "dune");

    await user.click(screen.getByRole("button", { name: DEFAULT_CLEAR_LABEL }));

    expect(searchInput()).toHaveValue("");
    expect(searchInput()).toHaveFocus();
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("sends no pending query once the field is cleared", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    renderWithProviders(searchBox({ onSearch }));
    await user.type(searchInput(), "dune");

    await user.click(screen.getByRole("button", { name: DEFAULT_CLEAR_LABEL }));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("drops a pending draft on an external reset while the applied query is already empty", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    const { rerender } = renderWithProviders(searchBox({ onSearch, resetKey: 0 }));
    await user.type(searchInput(), "dune");

    rerender(searchBox({ onSearch, resetKey: 1 }));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(searchInput()).toHaveValue("");
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("keeps the same focused field through an external reset", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { rerender } = renderWithProviders(searchBox({ onSearch: vi.fn(), resetKey: 0 }));
    const input = searchInput();
    await user.type(input, "dune");

    rerender(searchBox({ onSearch: vi.fn(), resetKey: 1 }));

    expect(input).toHaveFocus();
  });

  it("sends no pending query after it unmounts", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    const { unmount } = renderWithProviders(searchBox({ onSearch }));
    await user.type(searchInput(), "dune");

    unmount();
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("replaces a pending draft with the query a navigation brings and sends nothing", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    const { rerender } = renderWithProviders(searchBox({ onSearch }));
    await user.type(searchInput(), "dune");

    rerender(searchBox({ onSearch, value: "tolkien" }));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(searchInput()).toHaveValue("tolkien");
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("keeps newer typing when an earlier query is acknowledged late", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    const { rerender } = renderWithProviders(searchBox({ onSearch }));
    await user.type(searchInput(), "ab");
    await act(() => vi.advanceTimersByTimeAsync(300));
    await user.type(searchInput(), "c");

    rerender(searchBox({ onSearch, value: "ab" }));
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(searchInput()).toHaveValue("abc");
    expect(onSearch.mock.calls).toEqual([["ab"], ["abc"]]);
  });

  it("never sends the same normalized query twice", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onSearch = vi.fn();
    renderWithProviders(searchBox({ onSearch }));
    await user.type(searchInput(), "dune");
    await act(() => vi.advanceTimersByTimeAsync(300));

    await user.type(searchInput(), " {Enter}");
    await act(() => vi.advanceTimersByTimeAsync(300));

    expect(onSearch.mock.calls).toEqual([["dune"]]);
  });
});
