import "@testing-library/jest-dom/vitest";
import type { CustomListCard } from "@app/shared";

import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeCustomListCard, makeCustomListDetail } from "@/features/lists/model/lists.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { ListDraft } from "../model/book-organization-fields";

import { ListMultiselect } from "./list-multiselect";

const copy = messages.books.organization;
const FAR_LIST = makeCustomListCard({ id: "list-far", name: "Ялинкові історії" });
const FIRST_PAGE = Array.from({ length: 50 }, (_, index) =>
  makeCustomListCard({ id: `list-${index}`, name: `Список ${index}` }),
);

const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();

let hasSearchFailed: boolean;

beforeEach(() => {
  hasSearchFailed = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === `/api/lists/${FAR_LIST.id}`) {
      return Promise.resolve(
        jsonResponse(makeCustomListDetail({ id: FAR_LIST.id, name: FAR_LIST.name })),
      );
    }
    if (hasSearchFailed) return Promise.resolve(jsonResponse({}, 400));
    if (url.searchParams.get("search") === "Ялинкові") {
      return Promise.resolve(jsonResponse(listsPage({ items: [FAR_LIST], pagesCount: 1 })));
    }
    return Promise.resolve(jsonResponse(listsPage({ items: FIRST_PAGE, pagesCount: 2 })));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ListMultiselect", () => {
  it("finds a list past the first page through the server search and keeps the term", async () => {
    renderWithProviders(<Host />);
    await openPicker();
    await screen.findByRole("option", { name: "Список 0" });
    expect(screen.queryByRole("option", { name: FAR_LIST.name })).not.toBeInTheDocument();

    const search = screen.getByPlaceholderText(copy.listsSearch);
    await userEvent.type(search, "Ялинкові");
    await userEvent.click(await screen.findByRole("option", { name: FAR_LIST.name }));

    expect(screen.getByTestId("selection")).toHaveTextContent(FAR_LIST.id);
    expect(search).toHaveValue("Ялинкові");
  });

  it("names a selected list that no loaded page contains", async () => {
    renderWithProviders(<Host initialListIds={[FAR_LIST.id]} />);

    expect(
      await screen.findByRole("button", { name: `Прибрати ${FAR_LIST.name}` }),
    ).toBeInTheDocument();
  });

  it("offers a retry when the lists did not load", async () => {
    hasSearchFailed = true;
    renderWithProviders(<Host />);
    await openPicker();

    expect(await screen.findByText(messages.books.lookup.error)).toBeInTheDocument();
    expect(screen.queryByText(copy.listsNone)).not.toBeInTheDocument();

    hasSearchFailed = false;
    await userEvent.click(screen.getByRole("option", { name: messages.common.retry }));

    expect(await screen.findByRole("option", { name: "Список 0" })).toBeInTheDocument();
  });
});

function Host({ initialListIds = [] }: { initialListIds?: string[] }) {
  const [listIds, setListIds] = useState(initialListIds);
  const [drafts, setDrafts] = useState<ListDraft[]>([]);
  return (
    <>
      <ListMultiselect
        drafts={drafts}
        id="lists"
        listIds={listIds}
        onChange={(next) => {
          setListIds(next.listIds);
          setDrafts(next.newLists);
        }}
      />
      <output data-testid="selection">{listIds.join(",")}</output>
    </>
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function listsPage({ items, pagesCount }: { items: CustomListCard[]; pagesCount: number }) {
  return { items, page: 1, pagesCount, pageSize: 50, totalCount: items.length };
}

async function openPicker() {
  await userEvent.click(screen.getByRole("button", { name: copy.listsPlaceholder }));
}
