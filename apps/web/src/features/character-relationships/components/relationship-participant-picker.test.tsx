import type { MediaView } from "@app/shared";
import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipParticipant } from "../model/relationship-form-schema";
import type { RelationshipPickerValueViewProps } from "./relationship-participant-picker";

import {
  makeCharacterPage,
  makeRelationshipAvatar,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipParticipantPicker } from "./relationship-participant-picker";

type BoxMetrics = Record<(typeof BOX_METRICS)[number], number>;

type PickerProps = ComponentProps<typeof RelationshipParticipantPicker>;

type RosterMatches = ReadonlyMap<string, readonly RosterPerson[]>;

type RosterPerson = Pick<RelationshipParticipant, "id" | "name"> & { avatar?: MediaView };

const picker = messages.relationships.editor.picker;

const PICKER = {
  clearHint: "Clear the center of the map",
  clearLabel: "Clear the chosen character",
  hintId: "relationship-participant-hint",
  id: "relationship-participant",
  label: messages.relationships.editor.participants.source,
  placeholder: "Find a character by name",
  qualifierSlot: "relationship-participant-qualifier",
  rosterPath: `/api/books/${RELATIONSHIP_FIXTURE.book.id}/characters`,
  unknownTerm: "Visenya",
} as const;

const AEGON = {
  conqueror: {
    id: "a0a0a0a0-0000-4000-8000-000000000001",
    line: "Aegon I Targaryen",
    name: "Aegon I Targaryen (the Conqueror)",
    qualifier: "the Conqueror",
  },
  sonOfRhaegar: {
    id: "a0a0a0a0-0000-4000-8000-000000000002",
    initial: "A",
    line: "Aegon Targaryen",
    name: "Aegon Targaryen (son of Rhaegar)",
    qualifier: "son of Rhaegar",
  },
  uncrowned: {
    id: "a0a0a0a0-0000-4000-8000-000000000003",
    line: "Aegon Targaryen",
    name: "Aegon Targaryen (the Uncrowned)",
    qualifier: "the Uncrowned",
  },
} as const;

const BOX_METRICS = ["clientHeight", "clientWidth", "scrollHeight", "scrollWidth"] as const;

const LINE_BOX = {
  clamped: { clientHeight: 20, clientWidth: 120, scrollHeight: 20, scrollWidth: 400 },
  fitting: { clientHeight: 20, clientWidth: 200, scrollHeight: 20, scrollWidth: 200 },
} as const satisfies Record<string, BoxMetrics>;

const NARROWER_SEARCH = {
  browse: [AEGON.conqueror, AEGON.sonOfRhaegar, AEGON.uncrowned],
  results: [AEGON.sonOfRhaegar, AEGON.uncrowned],
  term: "Aegon Targaryen",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let restoreMetrics: () => void = () => undefined;

function endingWith(fullName: string): (accessibleName: string) => boolean {
  return (accessibleName) => accessibleName.endsWith(fullName);
}

async function narrowTheOpenSearch() {
  serveRoster(NARROWER_SEARCH.browse, new Map([[NARROWER_SEARCH.term, NARROWER_SEARCH.results]]));
  await userEvent.click(trigger());
  await screen.findByRole("option", { name: endingWith(AEGON.conqueror.name) });
  await userEvent.type(searchInput(), NARROWER_SEARCH.term);
  await waitFor(() =>
    expect(screen.getAllByRole("option")).toHaveLength(NARROWER_SEARCH.results.length),
  );
}

function OwnerValue({ participant }: RelationshipPickerValueViewProps) {
  return <span>{participant.id}</span>;
}

function participantOf({ id, name }: RosterPerson): RelationshipParticipant {
  return { avatarUrl: null, id, name };
}

function renderPicker(props: Partial<PickerProps> = {}) {
  renderWithProviders(
    <>
      <label htmlFor={PICKER.id}>{PICKER.label}</label>
      <RelationshipParticipantPicker
        bookId={RELATIONSHIP_FIXTURE.book.id}
        excludedIds={[]}
        id={PICKER.id}
        invalid={false}
        onBlur={vi.fn()}
        onChange={vi.fn()}
        value={null}
        {...props}
      />
    </>,
  );
}

function searchInput(): HTMLElement {
  return screen.getByRole("combobox", { name: picker.search });
}

function serveRoster(people: readonly RosterPerson[], matches: RosterMatches = new Map()) {
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname !== PICKER.rosterPath) {
      return Promise.reject(new Error(`unexpected fetch: ${url.pathname}`));
    }
    const term = url.searchParams.get("search");
    const found = term === null ? people : (matches.get(term) ?? []);
    const items = found.map((person) => ({
      ...makeRosterCharacter(person),
      avatar: person.avatar ?? null,
    }));
    return Promise.resolve(
      new Response(JSON.stringify(makeCharacterPage(items)), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
  });
}

function stubLineBox(metrics: BoxMetrics) {
  const originals = BOX_METRICS.map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
  );

  for (const name of BOX_METRICS) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: () => metrics[name],
    });
  }

  restoreMetrics = () => {
    for (const [name, descriptor] of originals) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
        continue;
      }
      Object.defineProperty(HTMLElement.prototype, name, descriptor);
    }
  };
}

function trigger(): HTMLElement {
  return screen.getByRole("combobox", { name: PICKER.label });
}

beforeEach(() => {
  fetchMock.mockReset();
  serveRoster([AEGON.sonOfRhaegar, AEGON.uncrowned]);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  restoreMetrics();
  restoreMetrics = () => undefined;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipParticipantPicker opening", () => {
  it("opens with the search focused while the owner holds it open", async () => {
    renderPicker({ onOpenChange: vi.fn(), open: true });

    await waitFor(() => expect(searchInput()).toHaveFocus());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });

  it("leaves opening to the owner while the owner holds it closed", async () => {
    const onOpenChange = vi.fn();
    renderPicker({ onOpenChange, open: false });

    await userEvent.click(trigger());

    expect(onOpenChange.mock.calls).toEqual([[true]]);
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("opens on a trigger click when nobody controls it", async () => {
    renderPicker();
    expect(screen.queryByRole("combobox", { name: picker.search })).not.toBeInTheDocument();

    await userEvent.click(trigger());

    expect(await screen.findByRole("combobox", { name: picker.search })).toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });
});

describe("RelationshipParticipantPicker closing", () => {
  it("reports a blur when Escape closes a picker it opened itself", async () => {
    const onBlur = vi.fn();
    renderPicker({ onBlur });
    await userEvent.click(trigger());
    await waitFor(() => expect(searchInput()).toHaveFocus());
    expect(onBlur).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");

    expect(onBlur).toHaveBeenCalledOnce();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("asks the owner to close and reports a blur when Escape is pressed", async () => {
    const onBlur = vi.fn();
    const onOpenChange = vi.fn();
    renderPicker({ onBlur, onOpenChange, open: true });
    await waitFor(() => expect(searchInput()).toHaveFocus());

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(onBlur).toHaveBeenCalledOnce();
  });
});

describe("RelationshipParticipantPicker qualified names", () => {
  it("shows the chosen name and its qualifier as separate lines", () => {
    renderPicker({ value: participantOf(AEGON.conqueror) });

    expect(within(trigger()).getByText(AEGON.conqueror.line)).not.toHaveAttribute(
      "data-slot",
      PICKER.qualifierSlot,
    );
    expect(within(trigger()).getByText(AEGON.conqueror.qualifier)).toHaveAttribute(
      "data-slot",
      PICKER.qualifierSlot,
    );
  });

  it("keeps the whole chosen name as screen reader text", () => {
    renderPicker({ value: participantOf(AEGON.conqueror) });

    expect(within(trigger()).getByText(AEGON.conqueror.name)).toBeInTheDocument();
  });

  it("tells namesakes in the list apart by their qualifiers", async () => {
    renderPicker();

    await userEvent.click(trigger());
    const sonOfRhaegar = await screen.findByRole("option", {
      name: endingWith(AEGON.sonOfRhaegar.name),
    });
    const uncrowned = screen.getByRole("option", { name: endingWith(AEGON.uncrowned.name) });

    expect(within(sonOfRhaegar).getByText(AEGON.sonOfRhaegar.qualifier)).toHaveAttribute(
      "data-slot",
      PICKER.qualifierSlot,
    );
    expect(within(uncrowned).getByText(AEGON.uncrowned.qualifier)).toHaveAttribute(
      "data-slot",
      PICKER.qualifierSlot,
    );
  });
});

describe("RelationshipParticipantPicker avatars", () => {
  it("T7 shows the avatar of a character beside its qualifier in the list", async () => {
    serveRoster([{ ...AEGON.conqueror, avatar: makeRelationshipAvatar() }]);
    renderPicker();

    await userEvent.click(trigger());
    const conqueror = await screen.findByRole("option", {
      name: endingWith(AEGON.conqueror.name),
    });

    expect(await within(conqueror).findByRole("presentation")).toHaveAttribute(
      "src",
      RELATIONSHIP_FIXTURE.avatarUrl,
    );
    expect(within(conqueror).getByText(AEGON.conqueror.qualifier)).toBeInTheDocument();
  });

  it("T7 shows the initial of a character without an avatar beside its qualifier in the list", async () => {
    renderPicker();

    await userEvent.click(trigger());
    const sonOfRhaegar = await screen.findByRole("option", {
      name: endingWith(AEGON.sonOfRhaegar.name),
    });

    expect(within(sonOfRhaegar).getByText(AEGON.sonOfRhaegar.initial)).toBeInTheDocument();
    expect(within(sonOfRhaegar).queryByRole("presentation")).not.toBeInTheDocument();
    expect(within(sonOfRhaegar).getByText(AEGON.sonOfRhaegar.qualifier)).toBeInTheDocument();
  });
});

describe("RelationshipParticipantPicker narrower search", () => {
  it("highlights the first result once the narrower results arrive", async () => {
    renderPicker();

    await narrowTheOpenSearch();

    await waitFor(() =>
      expect(screen.getAllByRole("option").at(0)).toHaveAttribute("aria-selected", "true"),
    );
  });

  it("picks the first result on Enter once the narrower results arrive", async () => {
    const onChange = vi.fn();
    renderPicker({ onChange });
    await narrowTheOpenSearch();

    await userEvent.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledExactlyOnceWith(participantOf(AEGON.sonOfRhaegar));
  });
});

describe("RelationshipParticipantPicker without matches", () => {
  it("shows only the empty text when the owner gives no hint", async () => {
    renderPicker();
    await userEvent.click(trigger());

    await userEvent.type(searchInput(), PICKER.unknownTerm);
    await screen.findByText(picker.empty);

    expect(screen.getByRole("status")).toHaveTextContent(new RegExp(`^${picker.empty}$`));
  });
});

describe("RelationshipParticipantPicker full name tooltip", () => {
  it("shows the full name on focus once a line of it is cut short", async () => {
    stubLineBox(LINE_BOX.clamped);
    renderPicker({ value: participantOf(AEGON.conqueror) });

    await userEvent.tab();

    expect(trigger()).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(AEGON.conqueror.name);
  });

  it("offers no tooltip on focus while the whole name fits", async () => {
    stubLineBox(LINE_BOX.fitting);
    renderPicker({ value: participantOf(AEGON.conqueror) });

    await userEvent.tab();

    expect(trigger()).toHaveFocus();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("describes the chosen name by the field hint and the open full name tooltip", async () => {
    stubLineBox(LINE_BOX.clamped);
    renderPicker({ describedBy: PICKER.hintId, value: participantOf(AEGON.conqueror) });

    await userEvent.tab();
    const tooltip = await screen.findByRole("tooltip");

    expect(new Set(trigger().getAttribute("aria-describedby")?.split(" "))).toEqual(
      new Set([PICKER.hintId, tooltip.id]),
    );
  });

  it("describes the chosen name by the field hint alone once the tooltip closes", async () => {
    stubLineBox(LINE_BOX.clamped);
    renderPicker({ describedBy: PICKER.hintId, value: participantOf(AEGON.conqueror) });
    await userEvent.tab();
    await screen.findByRole("tooltip");

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    expect(trigger()).toHaveAttribute("aria-describedby", PICKER.hintId);
  });
});

describe("RelationshipParticipantPicker clear button", () => {
  it("offers no clear button while nobody is chosen", () => {
    renderPicker({ clear: { label: PICKER.clearLabel, onClear: vi.fn() }, value: null });

    expect(screen.queryByRole("button", { name: PICKER.clearLabel })).not.toBeInTheDocument();
  });

  it("offers no button at all when the owner gives no clear action", () => {
    renderPicker({ value: participantOf(AEGON.conqueror) });

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("names the clear button by the owner's label once someone is chosen", () => {
    renderPicker({
      clear: { label: PICKER.clearLabel, onClear: vi.fn() },
      value: participantOf(AEGON.conqueror),
    });

    expect(screen.getByRole("button", { name: PICKER.clearLabel })).toBeInTheDocument();
  });

  it("clears once on a click without opening the character list", async () => {
    const onClear = vi.fn();
    renderPicker({
      clear: { label: PICKER.clearLabel, onClear },
      value: participantOf(AEGON.conqueror),
    });

    await userEvent.click(screen.getByRole("button", { name: PICKER.clearLabel }));

    expect(onClear).toHaveBeenCalledOnce();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("moves focus from the trigger to the clear button on Tab", async () => {
    renderPicker({
      clear: { label: PICKER.clearLabel, onClear: vi.fn() },
      value: participantOf(AEGON.conqueror),
    });
    await userEvent.tab();
    expect(trigger()).toHaveFocus();

    await userEvent.tab();

    expect(screen.getByRole("button", { name: PICKER.clearLabel })).toHaveFocus();
  });

  it("clears once on Enter from the focused clear button", async () => {
    const onClear = vi.fn();
    renderPicker({
      clear: { label: PICKER.clearLabel, onClear },
      value: participantOf(AEGON.conqueror),
    });
    await userEvent.tab();
    await userEvent.tab();

    await userEvent.keyboard("{Enter}");

    expect(onClear).toHaveBeenCalledOnce();
  });

  it("explains the clear button in a tooltip on hover when the owner gives a hint", async () => {
    renderPicker({
      clear: { hint: PICKER.clearHint, label: PICKER.clearLabel, onClear: vi.fn() },
      value: participantOf(AEGON.conqueror),
    });

    await userEvent.hover(screen.getByRole("button", { name: PICKER.clearLabel }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(PICKER.clearHint);
  });

  it("shows no tooltip over the clear button when the owner gives no hint", async () => {
    renderPicker({
      clear: { label: PICKER.clearLabel, onClear: vi.fn() },
      value: participantOf(AEGON.conqueror),
    });

    await userEvent.hover(screen.getByRole("button", { name: PICKER.clearLabel }));

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});

describe("RelationshipParticipantPicker empty trigger", () => {
  it("shows the owner's placeholder instead of the default one while nobody is chosen", () => {
    renderPicker({ placeholder: PICKER.placeholder });

    expect(within(trigger()).getByText(PICKER.placeholder)).toBeInTheDocument();
    expect(within(trigger()).queryByText(picker.placeholder)).not.toBeInTheDocument();
  });

  it("shows the default placeholder when the owner gives none", () => {
    renderPicker();

    expect(within(trigger()).getByText(picker.placeholder)).toBeInTheDocument();
  });

  it("shows the chosen name rather than the owner's placeholder once someone is chosen", () => {
    renderPicker({ placeholder: PICKER.placeholder, value: participantOf(AEGON.conqueror) });

    expect(within(trigger()).getByText(AEGON.conqueror.name)).toBeInTheDocument();
    expect(within(trigger()).queryByText(PICKER.placeholder)).not.toBeInTheDocument();
  });
});

describe("RelationshipParticipantPicker owner's value", () => {
  it("shows the owner's value in place of the chosen character chip", () => {
    renderPicker({
      value: participantOf(AEGON.conqueror),
      valueView: OwnerValue,
    });

    expect(within(trigger()).getByText(AEGON.conqueror.id)).toBeInTheDocument();
    expect(within(trigger()).queryByText(AEGON.conqueror.qualifier)).not.toBeInTheDocument();
  });
});

describe("RelationshipParticipantPicker chosen name fit", () => {
  it("keeps the chosen name on one fixed-height line that cuts long text short by default", () => {
    renderPicker({ value: participantOf(AEGON.conqueror) });

    expect(trigger()).toHaveClass("h-11", "whitespace-nowrap");
    expect(within(trigger()).getByText(AEGON.conqueror.line)).toHaveClass("truncate");
    expect(within(trigger()).getByText(AEGON.conqueror.qualifier)).toHaveClass("truncate");
  });

  it("lets a long chosen name wrap and the trigger grow when the owner asks for wrapping", () => {
    renderPicker({ value: participantOf(AEGON.conqueror), valueFit: "wrap" });

    expect(trigger()).toHaveClass("h-auto", "whitespace-normal");
    expect(trigger()).not.toHaveClass("h-11");
    expect(trigger()).not.toHaveClass("whitespace-nowrap");
    expect(within(trigger()).getByText(AEGON.conqueror.line)).not.toHaveClass("truncate");
    expect(within(trigger()).getByText(AEGON.conqueror.qualifier)).not.toHaveClass("truncate");
  });
});
