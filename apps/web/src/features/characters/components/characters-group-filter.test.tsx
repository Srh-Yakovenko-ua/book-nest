import "@testing-library/jest-dom/vitest";
import type { CharacterGroupSummaryView } from "@app/shared";

import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { CharactersGroupFilter } from "./characters-group-filter";

const copy = messages.characters.catalog.filters;
const HUNTERS = makeGroup({ id: "group-hunters", name: "Мисливці" });
const SAILORS = makeGroup({ id: "group-sailors", name: "Моряки" });
const WITCHERS = makeGroup({ id: "group-witchers", name: "Відьмаки" });

const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();

let hasListFailed: boolean;

beforeEach(() => {
  hasListFailed = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === `/api/character-groups/${WITCHERS.id}`) {
      return Promise.resolve(jsonResponse({ ...WITCHERS, members: [] }));
    }
    if (hasListFailed) return Promise.resolve(jsonResponse({}, 400));
    if (url.searchParams.get("q") === "Відьмаки") {
      return Promise.resolve(jsonResponse(page({ items: [WITCHERS], number: 1, pagesCount: 1 })));
    }
    return Promise.resolve(
      jsonResponse(
        url.searchParams.get("pageNumber") === "2"
          ? page({ items: [SAILORS], number: 2, pagesCount: 2 })
          : page({ items: [HUNTERS], number: 1, pagesCount: 2 }),
      ),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CharactersGroupFilter", () => {
  it("loads the next page on request", async () => {
    renderWithProviders(<Host />);
    await screen.findByRole("button", { name: /Мисливці/ });

    await userEvent.click(screen.getByRole("button", { name: messages.common.picker.loadMore }));

    expect(await screen.findByRole("button", { name: /Моряки/ })).toBeInTheDocument();
  });

  it("finds a group off the loaded pages through the server search", async () => {
    renderWithProviders(<Host />);
    await screen.findByRole("button", { name: /Мисливці/ });

    await userEvent.type(screen.getByLabelText(copy.groupSearch), "Відьмаки");
    await userEvent.click(await screen.findByRole("button", { name: /Відьмаки/ }));

    expect(screen.getByTestId("selection")).toHaveTextContent(WITCHERS.id);
  });

  it("keeps a selected group that no loaded page contains", async () => {
    renderWithProviders(<Host initial={[WITCHERS.id]} />);

    expect(await screen.findByRole("button", { name: /Відьмаки/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("offers a retry instead of claiming there are no groups", async () => {
    hasListFailed = true;
    renderWithProviders(<Host />);

    expect(await screen.findByText(messages.common.filters.loadError)).toBeInTheDocument();
    expect(screen.queryByText(copy.noGroups)).not.toBeInTheDocument();

    hasListFailed = false;
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect(await screen.findByRole("button", { name: /Мисливці/ })).toBeInTheDocument();
  });
});

function Host({ initial = [] }: { initial?: string[] }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CharactersGroupFilter
        counts={undefined}
        countsPending={false}
        onChange={setValue}
        value={value}
      />
      <output data-testid="selection">{value.join(",")}</output>
    </>
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function makeGroup({ id, name }: { id: string; name: string }): CharacterGroupSummaryView {
  return {
    createdAt: "2026-01-01T00:00:00.000Z",
    customType: null,
    description: null,
    hiddenFields: [],
    id,
    isSpoiler: false,
    memberCount: 1,
    name,
    seriesId: null,
    type: "clan",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function page({
  items,
  number,
  pagesCount,
}: {
  items: CharacterGroupSummaryView[];
  number: number;
  pagesCount: number;
}) {
  return { items, page: number, pagesCount, pageSize: 50, totalCount: pagesCount };
}
