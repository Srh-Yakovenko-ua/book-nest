import type { CharacterGraphClusterView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { act, createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";

import {
  makeRelationshipGraph,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { buildNetworkIndex, toNetworkBucketId } from "../../model/workspace/graph-network-index";
import { GraphNetworkSearch } from "./graph-network-search";

const copy = messages.relationships.workspace.networkSearch;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.networkSearch",
});

const GROUPS = {
  maesters: { id: "0a0a0a0a-0000-4000-8000-000000000003", name: "Maesters" },
  marauders: { id: "0a0a0a0a-0000-4000-8000-000000000001", name: "Marauders" },
  market: { id: "0a0a0a0a-0000-4000-8000-000000000002", name: "Old Market" },
} as const;

const CLUSTERS: CharacterGraphClusterView[] = [
  {
    groupType: "family",
    id: GROUPS.marauders.id,
    kind: "group",
    name: GROUPS.marauders.name,
    size: 2,
  },
  {
    groupType: "family",
    id: GROUPS.market.id,
    kind: "group",
    name: GROUPS.market.name,
    size: 1,
  },
];

const CHARACTERS = {
  jonInMarauders: makeRelationshipGraphNode({
    clusterId: GROUPS.marauders.id,
    id: "0b0b0b0b-0000-4000-8000-000000000011",
    name: "Jon Snow",
  }),
  jonInMarket: makeRelationshipGraphNode({
    clusterId: GROUPS.market.id,
    id: "0b0b0b0b-0000-4000-8000-000000000012",
    name: "Jon Snow",
  }),
  luwin: makeRelationshipGraphNode({
    clusterId: GROUPS.maesters.id,
    id: "0b0b0b0b-0000-4000-8000-000000000015",
    name: "Maester Luwin",
  }),
  marcus: makeRelationshipGraphNode({
    clusterId: GROUPS.marauders.id,
    id: "0b0b0b0b-0000-4000-8000-000000000013",
    name: "Marcus",
  }),
  marek: makeRelationshipGraphNode({
    clusterId: null,
    id: "0b0b0b0b-0000-4000-8000-000000000014",
    name: "Marek",
  }),
};

const HIDDEN_GROUP: NetworkBucket = {
  id: toNetworkBucketId(GROUPS.maesters.id),
  key: GROUPS.maesters.id,
  label: { kind: "group", name: GROUPS.maesters.name },
  memberIds: [CHARACTERS.luwin.id],
};

const INDEX = buildNetworkIndex({
  graph: makeRelationshipGraph({
    clusterBy: "group",
    clusters: CLUSTERS,
    edges: [],
    nodes: [CHARACTERS.jonInMarauders, CHARACTERS.jonInMarket, CHARACTERS.marcus],
  }),
});

function indexOfNamesakes(count: number): NetworkIndex {
  return buildNetworkIndex({
    graph: makeRelationshipGraph({
      clusterBy: "group",
      clusters: CLUSTERS,
      edges: [],
      nodes: Array.from({ length: count }, (_, position) =>
        makeRelationshipGraphNode({
          clusterId: GROUPS.marauders.id,
          id: `0c0c0c0c-0000-4000-8000-${String(position + 1).padStart(12, "0")}`,
          name: `Arya ${position + 1}`,
        }),
      ),
    }),
  });
}

function labelOf(bucket: NetworkBucket): string {
  return bucket.label.kind === "group" ? (bucket.label.name ?? "") : bucket.key;
}

function renderSearch(overrides: Partial<ComponentProps<typeof GraphNetworkSearch>> = {}) {
  renderWithProviders(
    <GraphNetworkSearch
      blockedBuckets={[]}
      blockedGroupOf={() => null}
      blockedNodes={[]}
      index={INDEX}
      inputRef={createRef<HTMLInputElement>()}
      isPartial={false}
      labelOf={labelOf}
      onPickBlocked={vi.fn()}
      onPickBlockedGroup={vi.fn()}
      onPickCharacter={vi.fn()}
      onPickGroup={vi.fn()}
      {...overrides}
    />,
  );
}

function searchField(): HTMLElement {
  return screen.getByRole("combobox", { name: copy.label });
}

describe("GraphNetworkSearch", () => {
  it("is a text field with its placeholder, not a button standing in for one", () => {
    renderSearch();

    expect(searchField()).toHaveAttribute("placeholder", copy.placeholder);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("hands its text field to the given ref", () => {
    const inputRef = createRef<HTMLInputElement>();
    renderSearch({ inputRef });

    expect(inputRef.current).toBe(searchField());
  });

  it("hints what to type once the empty field is clicked", async () => {
    renderSearch();

    await userEvent.click(searchField());

    expect(await screen.findByText(copy.hint)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("stays closed when the field only receives focus", () => {
    renderSearch();

    act(() => searchField().focus());

    expect(searchField()).toHaveFocus();
    expect(searchField()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(copy.hint)).not.toBeInTheDocument();
  });

  it("opens the empty field with the down arrow", async () => {
    renderSearch();
    act(() => searchField().focus());

    await userEvent.keyboard("{ArrowDown}");

    expect(searchField()).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText(copy.hint)).toBeInTheDocument();
  });

  it("points the closed field at no list and no option", () => {
    renderSearch();

    expect(searchField()).toHaveAttribute("aria-expanded", "false");
    expect(searchField()).not.toHaveAttribute("aria-controls");
    expect(searchField()).not.toHaveAttribute("aria-activedescendant");
  });

  it("points the field back at no list and no option after Escape", async () => {
    renderSearch();
    await userEvent.type(searchField(), "marcus");

    await userEvent.keyboard("{Escape}");

    expect(searchField()).toHaveAttribute("aria-expanded", "false");
    expect(searchField()).not.toHaveAttribute("aria-controls");
    expect(searchField()).not.toHaveAttribute("aria-activedescendant");
  });

  it("points the open field at its results list and the highlighted option", async () => {
    renderSearch();

    await userEvent.type(searchField(), "jon snow");

    const highlighted = screen.getByRole("option", { selected: true });
    expect(screen.getAllByRole("option").indexOf(highlighted)).toBe(0);
    expect(searchField()).toHaveAttribute("aria-expanded", "true");
    expect(searchField()).toHaveAttribute(
      "aria-controls",
      screen.getByRole("listbox", { name: copy.listLabel }).id,
    );
    expect(searchField()).toHaveAttribute("aria-activedescendant", highlighted.id);
  });

  it("moves the highlighted option the field points at with the down arrow", async () => {
    renderSearch();
    await userEvent.type(searchField(), "jon snow");

    await userEvent.keyboard("{ArrowDown}");

    const highlighted = screen.getByRole("option", { selected: true });
    expect(screen.getAllByRole("option").indexOf(highlighted)).toBe(1);
    expect(searchField()).toHaveAttribute("aria-activedescendant", highlighted.id);
  });

  it("lists the results under the field with each group's member count and each character's group", async () => {
    renderSearch();

    await userEvent.type(searchField(), "mar");

    const results = screen.getByRole("listbox", { name: copy.listLabel });
    const groups = within(results).getByRole("group", { name: copy.groups });
    const characters = within(results).getByRole("group", { name: copy.characters });
    expect(within(groups).getByText(GROUPS.marauders.name)).toBeInTheDocument();
    expect(within(groups).getByText(translate("groupMeta", { count: 2 }))).toBeInTheDocument();
    expect(within(characters).getByText(CHARACTERS.marcus.displayName)).toBeInTheDocument();
    expect(
      within(characters).getByText(
        translate("characterInGroupMeta", { group: GROUPS.marauders.name }),
      ),
    ).toBeInTheDocument();
  });

  it("announces how many results it found", async () => {
    renderSearch();

    await userEvent.type(searchField(), "marcus");

    expect(screen.getByRole("status")).toHaveTextContent(translate("found", { count: 1 }));
  });

  it("says nothing was found and drops the earlier result once no name matches", async () => {
    renderSearch();
    await userEvent.type(searchField(), "marcus");

    await userEvent.type(searchField(), "z");

    expect(await screen.findByText(copy.empty)).toBeInTheDocument();
    expect(screen.getByText(copy.emptyHint)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("announces that a partial map may miss the name when nothing is found", async () => {
    renderSearch({ isPartial: true });

    await userEvent.type(searchField(), "zzz");

    expect(screen.getByRole("status")).toHaveTextContent(copy.partialHint);
  });

  it("announces no partial map warning when the whole network is loaded and nothing is found", async () => {
    renderSearch({ isPartial: false });

    await userEvent.type(searchField(), "zzz");

    expect(screen.getByRole("status")).toHaveTextContent(translate("found", { count: 0 }));
    expect(screen.getByRole("status")).not.toHaveTextContent(copy.partialHint);
  });

  it("shows the first 30 of 31 matches and asks to refine the query", async () => {
    renderSearch({ index: indexOfNamesakes(31) });

    await userEvent.type(searchField(), "arya");

    expect(screen.getAllByRole("option")).toHaveLength(30);
    expect(screen.getByText(translate("refine", { count: 30 }))).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(translate("refine", { count: 30 }));
  });

  it("asks for no refinement when all 30 matches fit", async () => {
    renderSearch({ index: indexOfNamesakes(30) });

    await userEvent.type(searchField(), "arya");

    expect(screen.getAllByRole("option")).toHaveLength(30);
    expect(screen.queryByText(translate("refine", { count: 30 }))).not.toBeInTheDocument();
  });

  it("picks the highlighted group with Enter through the group handler", async () => {
    const onPickCharacter = vi.fn();
    const onPickGroup = vi.fn();
    renderSearch({ onPickCharacter, onPickGroup });

    await userEvent.type(searchField(), "old market");
    await userEvent.keyboard("{Enter}");

    expect(onPickGroup).toHaveBeenCalledExactlyOnceWith(`cluster:group:${GROUPS.market.id}`);
    expect(onPickCharacter).not.toHaveBeenCalled();
  });

  it("picks a clicked character through the character handler", async () => {
    const onPickCharacter = vi.fn();
    const onPickGroup = vi.fn();
    renderSearch({ onPickCharacter, onPickGroup });

    await userEvent.type(searchField(), "marcus");
    await userEvent.click(screen.getByRole("option", { name: /Marcus/ }));

    expect(onPickCharacter).toHaveBeenCalledExactlyOnceWith(CHARACTERS.marcus.id);
    expect(onPickGroup).not.toHaveBeenCalled();
  });

  it("keeps namesakes apart and picks the one the arrows highlight with Enter", async () => {
    const onPickCharacter = vi.fn();
    renderSearch({ onPickCharacter });

    await userEvent.type(searchField(), "jon snow");
    await userEvent.keyboard("{ArrowDown}");

    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(
      within(screen.getByRole("option", { selected: true })).getByText(
        translate("characterInGroupMeta", { group: GROUPS.market.name }),
      ),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Enter}");

    expect(onPickCharacter).toHaveBeenCalledExactlyOnceWith(CHARACTERS.jonInMarket.id);
  });

  it("lists a character hidden by the filters apart, explains why and hands it back on pick", async () => {
    const onPickBlocked = vi.fn();
    const onPickCharacter = vi.fn();
    renderSearch({ blockedNodes: [CHARACTERS.marek], onPickBlocked, onPickCharacter });

    await userEvent.type(searchField(), "marek");
    const blocked = screen.getByRole("group", { name: copy.blocked });
    expect(within(blocked).getByText(copy.blockedMeta)).toBeInTheDocument();
    await userEvent.click(within(blocked).getByText(CHARACTERS.marek.displayName));

    expect(onPickBlocked).toHaveBeenCalledExactlyOnceWith(CHARACTERS.marek);
    expect(onPickCharacter).not.toHaveBeenCalled();
  });

  it("lists a group hidden by the filters next to the hidden characters, apart from the shown groups", async () => {
    renderSearch({ blockedBuckets: [HIDDEN_GROUP], blockedNodes: [CHARACTERS.luwin] });

    await userEvent.type(searchField(), "maester");

    const blocked = screen.getByRole("group", { name: copy.blocked });
    expect(within(blocked).getByText(GROUPS.maesters.name)).toBeInTheDocument();
    expect(within(blocked).getByText(copy.blockedGroupMeta)).toBeInTheDocument();
    expect(within(blocked).getByText(CHARACTERS.luwin.displayName)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: copy.groups })).not.toBeInTheDocument();
  });

  it("names the group of a character hidden by the filters", async () => {
    renderSearch({
      blockedGroupOf: (characterId) =>
        characterId === CHARACTERS.luwin.id ? GROUPS.maesters.name : null,
      blockedNodes: [CHARACTERS.luwin],
    });

    await userEvent.type(searchField(), "luwin");

    expect(
      within(screen.getByRole("option", { name: /Maester Luwin/ })).getByText(
        translate("blockedInGroupMeta", { group: GROUPS.maesters.name }),
      ),
    ).toBeInTheDocument();
  });

  it("hands a picked hidden group to the hidden-group handler, not the group handler", async () => {
    const onPickBlockedGroup = vi.fn();
    const onPickGroup = vi.fn();
    renderSearch({ blockedBuckets: [HIDDEN_GROUP], onPickBlockedGroup, onPickGroup });

    await userEvent.type(searchField(), "maesters");
    await userEvent.click(screen.getByRole("option", { name: /Maesters/ }));

    expect(onPickBlockedGroup).toHaveBeenCalledExactlyOnceWith(HIDDEN_GROUP);
    expect(onPickGroup).not.toHaveBeenCalled();
  });

  it("clears the text with X and keeps the focus in the field", async () => {
    renderSearch();
    await userEvent.type(searchField(), "marcus");

    await userEvent.click(screen.getByRole("button", { name: copy.clear }));

    expect(searchField()).toHaveValue("");
    expect(searchField()).toHaveFocus();
  });

  it("clears the text without picking anything that would move the map", async () => {
    const onPickBlocked = vi.fn();
    const onPickBlockedGroup = vi.fn();
    const onPickCharacter = vi.fn();
    const onPickGroup = vi.fn();
    renderSearch({ onPickBlocked, onPickBlockedGroup, onPickCharacter, onPickGroup });
    await userEvent.type(searchField(), "marcus");

    await userEvent.click(screen.getByRole("button", { name: copy.clear }));

    expect(onPickBlocked).not.toHaveBeenCalled();
    expect(onPickBlockedGroup).not.toHaveBeenCalled();
    expect(onPickCharacter).not.toHaveBeenCalled();
    expect(onPickGroup).not.toHaveBeenCalled();
  });

  it("closes the results on Escape and keeps the typed text", async () => {
    const onPickCharacter = vi.fn();
    renderSearch({ onPickCharacter });
    await userEvent.type(searchField(), "marcus");

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox", { name: copy.listLabel })).not.toBeInTheDocument();
    expect(searchField()).toHaveValue("marcus");
    expect(onPickCharacter).not.toHaveBeenCalled();
  });

  it("leaves the focus where the pick moved it", async () => {
    renderWithProviders(<button type="button">{CHARACTERS.marcus.displayName}</button>);
    renderSearch({
      onPickCharacter: () =>
        screen.getByRole("button", { name: CHARACTERS.marcus.displayName }).focus(),
    });
    await userEvent.type(searchField(), "marcus");

    await userEvent.keyboard("{Enter}");
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(screen.queryByRole("listbox", { name: copy.listLabel })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: CHARACTERS.marcus.displayName })).toHaveFocus();
  });
});
