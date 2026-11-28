import type { BookCharacterSummaryView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import {
  makeBookCharacterSummary,
  makeCharacterSummary,
} from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { RELATIONSHIP_FIXTURE } from "../../model/relationships.fixtures";
import { GraphGuidedStart } from "./graph-guided-start";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const guided = messages.relationships.workspace.guided;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const { book: BOOK, ciri: CIRI, geralt: GERALT } = RELATIONSHIP_FIXTURE;

const SUMMARY_PATH = `/api/books/${BOOK.id}/character-summary`;

const PICKS = {
  ciri: translate("guided.pick", { name: CIRI.name }),
  geralt: translate("guided.pick", { name: GERALT.name }),
} as const;

const SUMMARIES = {
  searchOnly: makeBookCharacterSummary({ bookId: BOOK.id, top: [], totalVisibleCharacters: 3 }),
  withPicks: makeBookCharacterSummary({
    bookId: BOOK.id,
    top: [
      makeCharacterSummary({
        characterId: GERALT.id,
        id: "f1f1f1f1-0000-4000-8000-000000000031",
        name: GERALT.name,
      }),
      makeCharacterSummary({
        characterId: CIRI.id,
        id: "f1f1f1f1-0000-4000-8000-000000000032",
        name: CIRI.name,
      }),
    ],
    totalVisibleCharacters: 2,
  }),
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function renderGuidedStart(props: Partial<ComponentProps<typeof GraphGuidedStart>> = {}) {
  renderWithProviders(
    <GraphGuidedStart
      book={makeBookView({ id: BOOK.id })}
      onChoose={vi.fn()}
      onOpenPicker={vi.fn()}
      view="person"
      {...props}
    />,
  );
}

function serveSummary(summary: BookCharacterSummaryView) {
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname !== SUMMARY_PATH) {
      return Promise.reject(new Error(`unexpected fetch: ${url.pathname}`));
    }
    return Promise.resolve(
      new Response(JSON.stringify(summary), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  serveSummary(SUMMARIES.withPicks);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphGuidedStart person view", () => {
  it("opens the character picker from its main action", async () => {
    const onOpenPicker = vi.fn();
    renderGuidedStart({ onOpenPicker });
    expect(screen.getByRole("heading", { name: guided.personTitle })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: guided.choose }));

    expect(onOpenPicker).toHaveBeenCalledOnce();
  });

  it("points only to the search when the book offers no quick picks", async () => {
    serveSummary(SUMMARIES.searchOnly);
    renderGuidedStart();

    expect(await screen.findByText(guided.hintSearchOnly)).toBeInTheDocument();
    expect(screen.queryByText(guided.hint)).not.toBeInTheDocument();
  });

  it("invites a pick from the list below when the book offers quick picks", async () => {
    renderGuidedStart();

    expect(await screen.findByRole("button", { name: PICKS.geralt })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: PICKS.ciri })).toBeInTheDocument();
    expect(screen.getByText(guided.hint)).toBeInTheDocument();
  });
});

describe("GraphGuidedStart tree view", () => {
  it("asks for a character to trace the family from", async () => {
    renderGuidedStart({ view: "tree" });

    expect(await screen.findByRole("button", { name: PICKS.geralt })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: guided.treeTitle })).toBeInTheDocument();
    expect(screen.getByText(guided.treeHint)).toBeInTheDocument();
    expect(screen.queryByText(guided.hint)).not.toBeInTheDocument();
  });

  it("opens the character picker from the same main action", async () => {
    const onOpenPicker = vi.fn();
    renderGuidedStart({ onOpenPicker, view: "tree" });

    await userEvent.click(screen.getByRole("button", { name: guided.choose }));

    expect(onOpenPicker).toHaveBeenCalledOnce();
  });
});
