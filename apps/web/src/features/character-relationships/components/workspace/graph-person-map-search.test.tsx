import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { createTranslator } from "next-intl";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphPersonMapSearchSource } from "./graph-person-map-search";
import type { GraphPersonMapSearchMap } from "./graph-person-map-search-panel";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { toGraphConnections } from "../../model/workspace/graph-connections";
import { GENEALOGY_SEARCH } from "../../model/workspace/graph-genealogy-navigation";
import { GraphPersonMapSearchDialog, GraphPersonMapSearchPopover } from "./graph-person-map-search";

const copy = messages.relationships.workspace.mapSearch;

const personCopy = messages.relationships.workspace.panel.person;

const translateKin = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.kinRoles",
});

const translateMapSearch = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.mapSearch",
});

const translateWorkspace = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const RETURN_FOCUS_LABEL = "Map menu";

const CHARACTER = {
  arya: makeRelationshipGraphNode({
    gender: "female",
    id: "a0a0a0a0-0000-4000-8000-000000000001",
    name: "Arya Stark",
  }),
  bran: makeRelationshipGraphNode({
    gender: "male",
    id: "a0a0a0a0-0000-4000-8000-000000000007",
    name: "Bran Stark",
  }),
  catelyn: makeRelationshipGraphNode({
    gender: "female",
    id: "a0a0a0a0-0000-4000-8000-000000000002",
    name: "Catelyn Stark",
  }),
  jon: makeRelationshipGraphNode({
    gender: "male",
    id: "a0a0a0a0-0000-4000-8000-000000000003",
    name: "Jon Snow",
  }),
  rickon: makeRelationshipGraphNode({
    gender: "male",
    id: "a0a0a0a0-0000-4000-8000-000000000004",
    name: "Rickon Stark",
  }),
  robb: makeRelationshipGraphNode({
    gender: "male",
    id: "a0a0a0a0-0000-4000-8000-000000000005",
    name: "Robb Stark",
  }),
  sansa: makeRelationshipGraphNode({
    gender: "female",
    id: "a0a0a0a0-0000-4000-8000-000000000006",
    name: "Sansa Stark",
  }),
} as const;

const EDGES = [
  makeRelationshipGraphEdge({
    id: "e0e0e0e0-0000-4000-8000-000000000001",
    source: CHARACTER.catelyn.id,
    target: CHARACTER.arya.id,
    type: "biological_parent_of",
  }),
  makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "e0e0e0e0-0000-4000-8000-000000000002",
    source: CHARACTER.arya.id,
    target: CHARACTER.jon.id,
    type: "sibling_of",
    typeHidden: true,
  }),
  makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "e0e0e0e0-0000-4000-8000-000000000003",
    source: CHARACTER.arya.id,
    target: CHARACTER.sansa.id,
    type: "sibling_of",
  }),
  makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "e0e0e0e0-0000-4000-8000-000000000004",
    source: CHARACTER.sansa.id,
    target: CHARACTER.robb.id,
    type: "sibling_of",
  }),
  makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "e0e0e0e0-0000-4000-8000-000000000005",
    source: CHARACTER.robb.id,
    target: CHARACTER.rickon.id,
    type: "sibling_of",
  }),
];

const MAP = toMap([
  [CHARACTER.arya, 0],
  [CHARACTER.catelyn, 1],
  [CHARACTER.jon, 1],
  [CHARACTER.sansa, 1],
  [CHARACTER.robb, 2],
  [CHARACTER.rickon, 3],
]);

const SELECTED_MAP: GraphPersonMapSearchMap = { ...MAP, selectedId: CHARACTER.sansa.id };

const SELECTED_TRIGGER = translateMapSearch("selectedTrigger", {
  name: CHARACTER.sansa.displayName,
});

const MAP_WITHOUT_JON = toMap([
  [CHARACTER.arya, 0],
  [CHARACTER.catelyn, 1],
  [CHARACTER.sansa, 1],
  [CHARACTER.robb, 2],
  [CHARACTER.rickon, 3],
]);

const MAP_WITH_BRAN = toMap([
  [CHARACTER.arya, 0],
  [CHARACTER.bran, 1],
]);

function MapSearchDialogHost({
  map,
  onOpenChange,
  onSelect,
}: {
  map: GraphPersonMapSearchMap;
  onOpenChange: (open: boolean) => void;
  onSelect: (characterId: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const returnFocus = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={returnFocus} type="button">
        {RETURN_FOCUS_LABEL}
      </button>
      <GraphPersonMapSearchDialog
        map={map}
        onOpenChange={(next) => {
          onOpenChange(next);
          setOpen(next);
        }}
        onSelect={onSelect}
        open={open}
        returnFocus={returnFocus}
      />
    </>
  );
}

function MapSearchWithSelection({ onClear }: { onClear: () => void }) {
  const [selectedId, setSelectedId] = useState<Nullable<string>>(CHARACTER.sansa.id);

  return (
    <GraphPersonMapSearchPopover
      map={{ ...MAP, selectedId }}
      onClear={() => {
        onClear();
        setSelectedId(null);
      }}
      onSelect={setSelectedId}
    />
  );
}

function MapThatDropsJonOnEnter({ onSelect }: { onSelect: (characterId: string) => void }) {
  const [map, setMap] = useState(MAP);

  return (
    <div
      onKeyDownCapture={(event) => {
        if (event.key === "Enter") setMap(MAP_WITHOUT_JON);
      }}
    >
      <GraphPersonMapSearchPopover map={map} onClear={vi.fn()} onSelect={onSelect} />
    </div>
  );
}

async function openSearch(triggerName = copy.trigger): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: triggerName }));
  return screen.findByRole("listbox", { name: copy.results });
}

function renderPopover(source: Partial<GraphPersonMapSearchSource> & { compact?: boolean } = {}) {
  return renderWithProviders(
    <GraphPersonMapSearchPopover map={MAP} onClear={vi.fn()} onSelect={vi.fn()} {...source} />,
  );
}

function toMap(placed: readonly [CharacterGraphNodeView, number][]): GraphPersonMapSearchMap {
  const characters = placed.map(([node, hop]) => {
    const character = {
      branchSize: 0,
      canCollapse: false,
      canExpand: false,
      hop,
      isRoot: hop === 0,
      node,
    };
    return [node.id, character] as const;
  });
  return {
    characters: new Map(characters),
    connections: toGraphConnections(EDGES),
    edges: EDGES,
    rootId: CHARACTER.arya.id,
    selectedId: null,
  };
}

describe("GraphPersonMapSearchPopover trigger", () => {
  it("prompts the search and offers no clear button while nobody is selected", () => {
    renderPopover();

    expect(screen.getByRole("button", { name: copy.trigger })).toHaveTextContent(copy.trigger);
    expect(screen.queryByRole("button", { name: copy.clear })).not.toBeInTheDocument();
  });

  it("shows the selected character on the trigger", () => {
    renderPopover({ map: SELECTED_MAP });

    const trigger = screen.getByRole("button", { name: SELECTED_TRIGGER });

    expect(trigger).toHaveTextContent(CHARACTER.sansa.displayName);
    expect(trigger).not.toHaveTextContent(copy.trigger);
  });

  it("captions the selected character as chosen on the map", () => {
    renderPopover({ map: SELECTED_MAP });

    expect(screen.getByRole("button", { name: SELECTED_TRIGGER })).toHaveTextContent(
      copy.selectedCaption,
    );
  });

  it("explains the clear button in a tooltip on hover", async () => {
    renderPopover({ map: SELECTED_MAP });

    await userEvent.hover(screen.getByRole("button", { name: copy.clear }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(copy.clearHint);
  });

  it("keeps the clear button beside the trigger rather than inside it", () => {
    renderPopover({ map: SELECTED_MAP });

    const trigger = screen.getByRole("button", { name: SELECTED_TRIGGER });

    expect(screen.getByRole("button", { name: copy.clear })).toBeInTheDocument();
    expect(within(trigger).queryByRole("button", { name: copy.clear })).not.toBeInTheDocument();
  });

  it("clears the selection from its own button and leaves the focus on the trigger", async () => {
    const onClear = vi.fn();
    renderWithProviders(<MapSearchWithSelection onClear={onClear} />);

    await userEvent.click(screen.getByRole("button", { name: copy.clear }));

    expect(onClear).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: copy.trigger })).toHaveFocus();
  });
});

describe("GraphPersonMapSearchPopover at compact width", () => {
  it("opens the search as a dialog headed by its title", async () => {
    renderPopover({ compact: true });

    await userEvent.click(screen.getByRole("button", { name: copy.trigger }));

    const dialog = await screen.findByRole("dialog", { name: copy.title });
    expect(within(dialog).getByRole("heading", { name: copy.title })).toBeInTheDocument();
  });

  it("returns the focus to its trigger once the dialog is dismissed", async () => {
    renderPopover({ compact: true });
    const trigger = screen.getByRole("button", { name: copy.trigger });

    await userEvent.click(trigger);
    await screen.findByRole("dialog", { name: copy.title });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("GraphPersonMapSearchPopover", () => {
  it("lists every character on the map in name order once it opens", async () => {
    renderPopover();

    const options = within(await openSearch()).getAllByRole("option");

    expect(options).toHaveLength(6);
    expect(options[0]).toHaveTextContent(CHARACTER.arya.displayName);
    expect(options[1]).toHaveTextContent(CHARACTER.catelyn.displayName);
    expect(options[2]).toHaveTextContent(CHARACTER.jon.displayName);
    expect(options[3]).toHaveTextContent(CHARACTER.rickon.displayName);
    expect(options[4]).toHaveTextContent(CHARACTER.robb.displayName);
    expect(options[5]).toHaveTextContent(CHARACTER.sansa.displayName);
  });

  it("heads the open search with its title and description", async () => {
    renderPopover();

    await openSearch();

    expect(screen.getByRole("heading", { hidden: true, name: copy.title })).toBeInTheDocument();
    expect(screen.getByText(copy.description)).toBeInTheDocument();
  });

  it("names the search field by the title and describes it with the description", async () => {
    renderPopover();

    await openSearch();

    expect(screen.getByRole("combobox", { name: copy.title })).toHaveAccessibleDescription(
      copy.description,
    );
  });

  it("marks the row of the selected character as current", async () => {
    renderPopover({ map: SELECTED_MAP });

    await openSearch(SELECTED_TRIGGER);

    expect(screen.getByRole("option", { name: /Sansa Stark/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("option", { name: /Arya Stark/ })).not.toHaveAttribute("aria-current");
  });

  it("marks the row of the map center", async () => {
    renderPopover();

    await openSearch();

    expect(screen.getByRole("option", { name: /Arya Stark/ })).toHaveTextContent(personCopy.root);
  });

  it("names a direct neighbour by the role they play for the map center", async () => {
    renderPopover({ map: SELECTED_MAP });

    await openSearch(SELECTED_TRIGGER);

    expect(screen.getByRole("option", { name: /Catelyn Stark/ })).toHaveTextContent(
      translateKin("parent", { gender: "female" }),
    );
  });

  it("calls a direct neighbour with only hidden relationships a direct link", async () => {
    renderPopover();

    await openSearch();
    const jon = screen.getByRole("option", { name: /Jon Snow/ });

    expect(jon).toHaveTextContent(translateWorkspace("centerDistance", { count: 0 }));
    expect(jon).not.toHaveTextContent(translateKin("sibling", { gender: "male" }));
  });

  it("counts the characters that stand between the map center and a farther row", async () => {
    renderPopover();

    await openSearch();

    expect(screen.getByRole("option", { name: /Robb Stark/ })).toHaveTextContent(
      translateWorkspace("centerDistance", { count: 1 }),
    );
    expect(screen.getByRole("option", { name: /Rickon Stark/ })).toHaveTextContent(
      translateWorkspace("centerDistance", { count: 2 }),
    );
  });

  it("narrows the results to the names that hold the typed text", async () => {
    renderPopover();

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.title }), "stark");

    expect(screen.getAllByRole("option")).toHaveLength(5);
    expect(screen.queryByRole("option", { name: /Jon Snow/ })).not.toBeInTheDocument();
  });

  it("explains that nothing on the map matches without offering a button", async () => {
    renderPopover();

    const results = await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.title }), "Baela");

    expect(await within(results).findByText(copy.noMatch.title)).toBeInTheDocument();
    expect(within(results).getByText(copy.noMatch.text)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("announces that nothing on the map matches the typed text", async () => {
    renderPopover();

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.title }), "Baela");

    expect(screen.getByRole("status")).toHaveTextContent(copy.noMatch.text);
  });

  it("falls silent again once the typed text matches a character on the map", async () => {
    renderPopover();

    await openSearch();
    const search = screen.getByRole("combobox", { name: copy.title });
    await userEvent.type(search, "Baela");
    await userEvent.clear(search);
    await userEvent.type(search, "sansa");

    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("caps the typed text at the shared genealogy search length", async () => {
    renderPopover();

    await openSearch();

    expect(screen.getByRole("combobox", { name: copy.title })).toHaveAttribute(
      "maxlength",
      String(GENEALOGY_SEARCH.maxQueryLength),
    );
  });

  it("hands the highlighted character over on Enter and refocuses the trigger", async () => {
    const onSelect = vi.fn();
    renderPopover({ onSelect });

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.title }), "{ArrowDown}{Enter}");

    await waitFor(() => expect(onSelect).toHaveBeenCalledExactlyOnceWith(CHARACTER.catelyn.id));
    expect(screen.getByRole("button", { name: copy.trigger })).toHaveFocus();
  });

  it("hands a clicked character over and returns the focus to the trigger", async () => {
    const onSelect = vi.fn();
    renderPopover({ onSelect });

    await openSearch();
    await userEvent.click(screen.getByRole("option", { name: /Sansa Stark/ }));

    await waitFor(() => expect(onSelect).toHaveBeenCalledExactlyOnceWith(CHARACTER.sansa.id));
    expect(screen.getByRole("button", { name: copy.trigger })).toHaveFocus();
  });

  it("closes on Escape back on its trigger without handing anyone over", async () => {
    const onSelect = vi.fn();
    renderPopover({ onSelect });
    const trigger = screen.getByRole("button", { name: copy.trigger });

    await openSearch();
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("follows the map when its characters change while the search is open", async () => {
    const view = renderPopover();

    await openSearch();
    view.rerender(
      <GraphPersonMapSearchPopover map={MAP_WITH_BRAN} onClear={vi.fn()} onSelect={vi.fn()} />,
    );

    expect(await screen.findByRole("option", { name: /Bran Stark/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Catelyn Stark/ })).not.toBeInTheDocument();
  });

  it("hands nobody over when the picked character leaves the map before closing", async () => {
    const onSelect = vi.fn();
    renderWithProviders(<MapThatDropsJonOnEnter onSelect={onSelect} />);
    const trigger = screen.getByRole("button", { name: copy.trigger });

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.title }), "jon");
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("GraphPersonMapSearchDialog", () => {
  it("names itself by the title and shows the description", async () => {
    renderWithProviders(
      <MapSearchDialogHost map={MAP} onOpenChange={vi.fn()} onSelect={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", { name: copy.title });

    expect(within(dialog).getByText(copy.description)).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(copy.description);
  });

  it("shows the title as its only heading", async () => {
    renderWithProviders(
      <MapSearchDialogHost map={MAP} onOpenChange={vi.fn()} onSelect={vi.fn()} />,
    );

    expect(await screen.findAllByRole("heading", { name: copy.title })).toHaveLength(1);
  });

  it("marks the row of the selected character as current", async () => {
    renderWithProviders(
      <MapSearchDialogHost map={SELECTED_MAP} onOpenChange={vi.fn()} onSelect={vi.fn()} />,
    );

    expect(await screen.findByRole("option", { name: /Sansa Stark/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("closes before it hands the picked character over and returns the focus", async () => {
    const settled = vi.fn();
    renderWithProviders(
      <MapSearchDialogHost
        map={MAP}
        onOpenChange={(open) => settled("openChange", open)}
        onSelect={(characterId) => settled("select", characterId)}
      />,
    );

    await userEvent.click(await screen.findByRole("option", { name: /Catelyn Stark/ }));

    await waitFor(() => expect(settled).toHaveBeenCalledTimes(2));
    expect(settled.mock.calls).toEqual([
      ["openChange", false],
      ["select", CHARACTER.catelyn.id],
    ]);
    expect(screen.getByRole("button", { name: RETURN_FOCUS_LABEL })).toHaveFocus();
  });

  it("returns the focus to the given element on Escape without handing anyone over", async () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <MapSearchDialogHost map={MAP} onOpenChange={vi.fn()} onSelect={onSelect} />,
    );

    await screen.findByRole("dialog", { name: copy.title });
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: RETURN_FOCUS_LABEL })).toHaveFocus(),
    );
    expect(onSelect).not.toHaveBeenCalled();
  });
});
