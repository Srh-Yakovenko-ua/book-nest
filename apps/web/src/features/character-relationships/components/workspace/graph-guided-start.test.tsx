import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import {
  makeBookCharacterSummary,
  makeCharacterSummary,
} from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import {
  makeCharacterPage,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphGuidedStart } from "./graph-guided-start";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const guided = messages.relationships.workspace.guided;

const FIELD = {
  label: messages.relationships.workspace.picker.label,
  search: messages.relationships.editor.picker.search,
} as const;

const VIEWS = ["person", "tree"] as const;

const DESCRIPTIONS = [
  ["person", guided.start.description.person],
  ["tree", guided.start.description.tree],
] as const;

const { book: BOOK, ciri: CIRI, geralt: GERALT } = RELATIONSHIP_FIXTURE;

const API = {
  roster: `/api/books/${BOOK.id}/characters`,
  summary: `/api/books/${BOOK.id}/character-summary`,
} as const;

const SUMMARIES = {
  empty: makeBookCharacterSummary({ bookId: BOOK.id, top: [], totalVisibleCharacters: 0 }),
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

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function renderGuidedStart(props: Partial<ComponentProps<typeof GraphGuidedStart>> = {}) {
  renderWithProviders(
    <GraphGuidedStart
      book={makeBookView({ id: BOOK.id })}
      onChoose={vi.fn()}
      pickerFocus={{ isRequested: false, onFocused: vi.fn() }}
      view="person"
      {...props}
    />,
  );
}

function serveSummary(summary: () => Promise<Response>) {
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    switch (url.pathname) {
      case API.roster:
        return json(makeCharacterPage([makeRosterCharacter(CIRI)]));
      case API.summary:
        return summary();
      default:
        return Promise.reject(new Error(`unexpected fetch: ${url.pathname}`));
    }
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  serveSummary(() => json(SUMMARIES.withPicks));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphGuidedStart start card", () => {
  it.each(DESCRIPTIONS)(
    "names the start card by its question and explains it in the %s view",
    async (view, description) => {
      renderGuidedStart({ view });

      const card = await screen.findByRole("region", { name: guided.start.title });

      expect(within(card).getByText(description)).toBeInTheDocument();
    },
  );

  it.each(DESCRIPTIONS)(
    "describes the central character field by the start card text in the %s view",
    async (view, description) => {
      renderGuidedStart({ view });

      expect(
        await screen.findByRole("combobox", { name: FIELD.label }),
      ).toHaveAccessibleDescription(description);
    },
  );

  it.each(VIEWS)("shows the connection art on the start card in the %s view", async (view) => {
    renderGuidedStart({ view });

    const card = await screen.findByRole("region", { name: guided.start.title });

    expect(within(card).getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining("connection.png"),
    );
  });

  it.each(VIEWS)(
    "offers a single central character field with its own placeholder in the %s view",
    async (view) => {
      renderGuidedStart({ view });

      const field = await screen.findByRole("combobox", { name: FIELD.label });

      expect(screen.getAllByRole("combobox")).toHaveLength(1);
      expect(within(field).getByText(guided.start.placeholder)).toBeInTheDocument();
    },
  );

  it.each(VIEWS)(
    "leaves out the main action, the characters link and the quick picks in the %s view",
    async (view) => {
      renderGuidedStart({ view });
      await screen.findByRole("region", { name: guided.start.title });

      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(screen.queryByText(GERALT.name)).not.toBeInTheDocument();
    },
  );

  it.each(VIEWS)(
    "reports the character picked from the start card with the keyboard in the %s view",
    async (view) => {
      const onChoose = vi.fn();
      const ciri = { name: (accessibleName: string) => accessibleName.endsWith(CIRI.name) };
      renderGuidedStart({ onChoose, view });
      await screen.findByRole("combobox", { name: FIELD.label });

      await userEvent.tab();
      await userEvent.keyboard("{Enter}");
      await waitFor(() =>
        expect(screen.getByRole("combobox", { name: FIELD.search })).toHaveFocus(),
      );
      await screen.findByRole("option", ciri);
      await userEvent.keyboard("{Home}");
      await screen.findByRole("option", { ...ciri, selected: true });
      await userEvent.keyboard("{Enter}");

      expect(onChoose).toHaveBeenCalledExactlyOnceWith(CIRI.id);
    },
  );

  it.each(VIEWS)(
    "moves the focus to the central character field on request without opening it in the %s view",
    async (view) => {
      renderGuidedStart({ pickerFocus: { isRequested: true, onFocused: vi.fn() }, view });

      const field = await screen.findByRole("combobox", { name: FIELD.label });

      await waitFor(() => expect(field).toHaveFocus());
      expect(field).toHaveAttribute("aria-expanded", "false");
    },
  );

  it.each(VIEWS)("reports the requested focus once it has landed in the %s view", async (view) => {
    const onFocused = vi.fn();
    renderGuidedStart({ pickerFocus: { isRequested: true, onFocused }, view });

    await waitFor(() => expect(screen.getByRole("combobox", { name: FIELD.label })).toHaveFocus());

    expect(onFocused).toHaveBeenCalledOnce();
  });

  it.each(VIEWS)("leaves the focus alone when nobody asks for it in the %s view", async (view) => {
    const onFocused = vi.fn();
    renderGuidedStart({ pickerFocus: { isRequested: false, onFocused }, view });

    const field = await screen.findByRole("combobox", { name: FIELD.label });

    expect(field).not.toHaveFocus();
    expect(onFocused).not.toHaveBeenCalled();
  });
});

describe("GraphGuidedStart while the characters load", () => {
  it.each(VIEWS)(
    "announces the loading while the book characters are on their way in the %s view",
    async (view) => {
      serveSummary(() => new Promise<Response>(() => undefined));
      renderGuidedStart({ view });

      expect(await screen.findByRole("status")).toHaveTextContent(messages.common.loading);
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
      expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    },
  );

  it.each(VIEWS)("says the characters failed to load in the %s view", async (view) => {
    serveSummary(() => json({ message: "Internal error" }, 500));
    renderGuidedStart({ view });

    expect(await screen.findByRole("heading", { name: guided.errorTitle })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it.each(VIEWS)(
    "brings the start card in once a retry loads the characters in the %s view",
    async (view) => {
      serveSummary(() => json({ message: "Internal error" }, 500));
      renderGuidedStart({ view });
      const retry = await screen.findByRole("button", { name: guided.retry });
      serveSummary(() => json(SUMMARIES.withPicks));

      await userEvent.click(retry);

      expect(await screen.findByRole("region", { name: guided.start.title })).toBeInTheDocument();
    },
  );
});

describe("GraphGuidedStart without characters", () => {
  it.each(VIEWS)("says the book has no characters in the %s view", async (view) => {
    serveSummary(() => json(SUMMARIES.empty));
    renderGuidedStart({ view });

    expect(
      await screen.findByRole("heading", { name: guided.noCharactersTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
