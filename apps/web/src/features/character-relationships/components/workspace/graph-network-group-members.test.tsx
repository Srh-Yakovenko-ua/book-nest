import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNetworkGroupMember } from "./graph-network-group-members";

import { makeRelationshipGraphNode } from "../../model/relationships.fixtures";
import { GraphNetworkGroupMembers } from "./graph-network-group-members";

const copy = messages.relationships.workspace;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const RETIRED_ON_MAP_LABEL = "на карті";

const SEARCH = {
  group: translate("networkGroup.members.search", { kind: "group" }),
  ungrouped: translate("networkGroup.members.search", { kind: "ungrouped" }),
};

const STARKS = {
  arya: makeRelationshipGraphNode({
    id: "0e0e0e0e-0000-4000-8000-000000000001",
    name: "Arya Stark",
  }),
  bran: makeRelationshipGraphNode({
    id: "0e0e0e0e-0000-4000-8000-000000000002",
    name: "Bran Stark",
  }),
  jon: makeRelationshipGraphNode({ id: "0e0e0e0e-0000-4000-8000-000000000003", name: "Jon Snow" }),
  rickon: makeRelationshipGraphNode({
    id: "0e0e0e0e-0000-4000-8000-000000000004",
    name: "Rickon Stark",
  }),
  robb: makeRelationshipGraphNode({
    id: "0e0e0e0e-0000-4000-8000-000000000005",
    name: "Robb Stark",
  }),
  sansa: makeRelationshipGraphNode({
    id: "0e0e0e0e-0000-4000-8000-000000000006",
    name: "Sansa Stark",
  }),
};

const FAMILY: GraphNetworkGroupMember[] = [
  { isOffMap: false, node: STARKS.arya },
  { isOffMap: true, node: STARKS.jon },
  { isOffMap: false, node: STARKS.sansa },
];

const HOUSEHOLD: GraphNetworkGroupMember[] = [
  { isOffMap: false, node: STARKS.arya },
  { isOffMap: false, node: STARKS.bran },
  { isOffMap: false, node: STARKS.jon },
  { isOffMap: false, node: STARKS.rickon },
  { isOffMap: false, node: STARKS.robb },
  { isOffMap: false, node: STARKS.sansa },
];

const GARRISON = Array.from({ length: 45 }, (_, index): GraphNetworkGroupMember => {
  const number = String(index + 1).padStart(2, "0");
  return {
    isOffMap: false,
    node: makeRelationshipGraphNode({
      id: `0f0f0f0f-0000-4000-8000-0000000000${number}`,
      name: `Soldier ${number}`,
    }),
  };
});

function characterRow(name: string): HTMLElement {
  return screen.getByRole("button", { name: (accessibleName) => accessibleName.startsWith(name) });
}

function renderMembers(overrides: Partial<ComponentProps<typeof GraphNetworkGroupMembers>> = {}) {
  renderWithProviders(
    <GraphNetworkGroupMembers
      initial={null}
      isPartial={false}
      kind="group"
      members={FAMILY}
      onListChange={vi.fn()}
      onOpen={vi.fn()}
      {...overrides}
    />,
  );
}

describe("GraphNetworkGroupMembers", () => {
  it("offers no search for five characters", () => {
    renderMembers({ members: HOUSEHOLD.slice(0, 5) });

    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("offers a search in the group for more than five characters", () => {
    renderMembers({ members: HOUSEHOLD });

    expect(screen.getByRole("searchbox", { name: SEARCH.group })).toBeInTheDocument();
  });

  it("offers a search among the characters for the ungrouped bucket", () => {
    renderMembers({ kind: "ungrouped", members: HOUSEHOLD });

    expect(screen.getByRole("searchbox", { name: SEARCH.ungrouped })).toBeInTheDocument();
  });

  it("filters the characters by name", async () => {
    renderMembers({ members: HOUSEHOLD });

    await userEvent.type(screen.getByRole("searchbox", { name: SEARCH.group }), "stark");

    expect(characterRow(STARKS.arya.displayName)).toBeInTheDocument();
    expect(characterRow(STARKS.sansa.displayName)).toBeInTheDocument();
    expect(screen.queryByText(STARKS.jon.displayName)).not.toBeInTheDocument();
  });

  it("says nothing matches when no character name matches", async () => {
    renderMembers({ members: HOUSEHOLD });

    await userEvent.type(screen.getByRole("searchbox", { name: SEARCH.group }), "targaryen");

    expect(screen.getByText(copy.networkPanel.list.noMatches)).toBeInTheDocument();
    expect(screen.queryByText(STARKS.arya.displayName)).not.toBeInTheDocument();
  });

  it("lists every character again once Escape clears the search", async () => {
    renderMembers({ members: HOUSEHOLD });
    const search = screen.getByRole("searchbox", { name: SEARCH.group });

    await userEvent.type(search, "stark");
    await userEvent.keyboard("{Escape}");

    expect(search).toHaveValue("");
    expect(characterRow(STARKS.jon.displayName)).toBeInTheDocument();
  });

  it("marks only the characters that are off the map", () => {
    renderMembers();

    expect(
      within(characterRow(STARKS.jon.displayName)).getByText(copy.networkGroup.members.offMap),
    ).toBeInTheDocument();
    expect(
      within(characterRow(STARKS.arya.displayName)).queryByText(copy.networkGroup.members.offMap),
    ).not.toBeInTheDocument();
  });

  it("never labels a character as being on the map", () => {
    renderMembers();

    expect(screen.queryByText(RETIRED_ON_MAP_LABEL)).not.toBeInTheDocument();
  });

  it("shows each character's initial where the character has no portrait", () => {
    renderMembers();

    expect(within(characterRow(STARKS.jon.displayName)).getByText("J")).toBeInTheDocument();
    expect(within(characterRow(STARKS.sansa.displayName)).getByText("S")).toBeInTheDocument();
  });

  it("opens the clicked character by its id and remembers its row", async () => {
    const onOpen = vi.fn();
    renderMembers({ onOpen });

    await userEvent.click(characterRow(STARKS.jon.displayName));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith({
      characterId: STARKS.jon.id,
      list: expect.objectContaining({ rowKey: STARKS.jon.id }),
    });
  });

  it("hands the current search over with the opened character", async () => {
    const onOpen = vi.fn();
    renderMembers({ members: HOUSEHOLD, onOpen });

    await userEvent.type(screen.getByRole("searchbox", { name: SEARCH.group }), "snow");
    await userEvent.click(characterRow(STARKS.jon.displayName));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith({
      characterId: STARKS.jon.id,
      list: expect.objectContaining({ query: "snow", rowKey: STARKS.jon.id }),
    });
  });

  it("restores the search the list was left with", () => {
    renderMembers({
      initial: { expanded: true, limit: 40, query: "snow", rowKey: STARKS.jon.id, scrollTop: 0 },
      members: HOUSEHOLD,
    });

    expect(screen.getByRole("searchbox", { name: SEARCH.group })).toHaveValue("snow");
    expect(characterRow(STARKS.jon.displayName)).toBeInTheDocument();
    expect(screen.queryByText(STARKS.arya.displayName)).not.toBeInTheDocument();
  });

  it("lists the first 40 of 45 characters and offers the remaining 5", () => {
    renderMembers({ members: GARRISON });

    expect(screen.getByText("Soldier 40")).toBeInTheDocument();
    expect(screen.queryByText("Soldier 41")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: translate("networkPanel.list.showMore", { count: 5 }) }),
    ).toBeInTheDocument();
  });

  it.each([45, 41])("says 40 of the %i characters are shown", (total) => {
    renderMembers({ members: GARRISON.slice(0, total) });

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(
      translate("networkPanel.list.shown.characters", { shown: 40, total }),
    );
    expect(status).not.toHaveClass("sr-only");
  });

  it("lists the remaining characters once show more is chosen", async () => {
    renderMembers({ members: GARRISON });

    await userEvent.click(
      screen.getByRole("button", { name: translate("networkPanel.list.showMore", { count: 5 }) }),
    );

    expect(screen.getByText("Soldier 45")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: translate("networkPanel.list.showMore", { count: 5 }) }),
    ).not.toBeInTheDocument();
  });

  it("reports the search as the list changes", async () => {
    const onListChange = vi.fn();
    renderMembers({ members: HOUSEHOLD, onListChange });

    await userEvent.type(screen.getByRole("searchbox", { name: SEARCH.group }), "snow");

    expect(onListChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ expanded: true, limit: 40, query: "snow" }),
    );
  });

  it("reports how many characters are shown once show more is chosen", async () => {
    const onListChange = vi.fn();
    renderMembers({ members: GARRISON, onListChange });

    await userEvent.click(
      screen.getByRole("button", { name: translate("networkPanel.list.showMore", { count: 5 }) }),
    );

    expect(onListChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ expanded: true, limit: 80, query: "" }),
    );
  });

  it("restores how many characters were shown", () => {
    renderMembers({
      initial: {
        expanded: true,
        limit: 80,
        query: "",
        rowKey: "0f0f0f0f-0000-4000-8000-000000000045",
        scrollTop: 0,
      },
      members: GARRISON,
    });

    expect(screen.getByText("Soldier 45")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: translate("networkPanel.list.showMore", { count: 5 }) }),
    ).not.toBeInTheDocument();
  });
});
