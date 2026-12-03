import type { CharacterGraphNodeView } from "@app/shared";

import { createTranslator } from "next-intl";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type {
  GraphPresentationCharacter,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";

import { makeRelationshipGraphNode } from "../../model/relationships.fixtures";
import { GENEALOGY_SEARCH } from "../../model/workspace/graph-genealogy-navigation";
import { GraphPersonMapSearchDialog, GraphPersonMapSearchPopover } from "./graph-person-map-search";

const copy = messages.relationships.workspace.mapSearch;

const personCopy = messages.relationships.workspace.panel.person;

const translatePerson = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.panel.person",
});

const RETURN_FOCUS_LABEL = "Map menu";

const RHAENYRA = makeRelationshipGraphNode({
  id: "a0a0a0a0-0000-4000-8000-000000000001",
  name: "Rhaenyra Targaryen",
});

const DAEMON = makeRelationshipGraphNode({
  id: "a0a0a0a0-0000-4000-8000-000000000002",
  name: "Daemon Targaryen",
});

const ALICENT = makeRelationshipGraphNode({
  id: "a0a0a0a0-0000-4000-8000-000000000003",
  name: "Alicent Hightower",
});

const AEGON = makeRelationshipGraphNode({
  id: "a0a0a0a0-0000-4000-8000-000000000004",
  name: "Aegon II Targaryen",
});

const JACAERYS = makeRelationshipGraphNode({
  id: "a0a0a0a0-0000-4000-8000-000000000005",
  name: "Jacaerys Velaryon",
});

const CHARACTERS = toCharacters([
  [RHAENYRA, 0],
  [DAEMON, 1],
  [ALICENT, 1],
  [AEGON, 2],
]);

const CHARACTERS_WITHOUT_DAEMON = toCharacters([
  [RHAENYRA, 0],
  [ALICENT, 1],
  [AEGON, 2],
]);

const CHARACTERS_WITH_JACAERYS = toCharacters([
  [RHAENYRA, 0],
  [JACAERYS, 1],
]);

function MapSearchDialogHost({
  onOpenChange,
  onSelect,
}: {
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
        characters={CHARACTERS}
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

function MapThatDropsDaemonOnEnter({ onSelect }: { onSelect: (characterId: string) => void }) {
  const [characters, setCharacters] = useState(CHARACTERS);

  return (
    <div
      onKeyDownCapture={(event) => {
        if (event.key === "Enter") setCharacters(CHARACTERS_WITHOUT_DAEMON);
      }}
    >
      <GraphPersonMapSearchPopover characters={characters} onSelect={onSelect} />
    </div>
  );
}

async function openSearch(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: copy.trigger }));
  return screen.findByRole("listbox", { name: copy.results });
}

function toCharacters(
  placed: [CharacterGraphNodeView, number][],
): GraphWorkspacePresentation["characters"] {
  return new Map(
    placed.map(([node, hop]): [string, GraphPresentationCharacter] => [
      node.id,
      { branchSize: 0, canCollapse: false, canExpand: false, hop, isRoot: hop === 0, node },
    ]),
  );
}

describe("GraphPersonMapSearchPopover", () => {
  it("lists every character on the map in name order once it opens", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    const options = within(await openSearch()).getAllByRole("option");

    expect(options).toHaveLength(4);
    expect(options[0]).toHaveTextContent(AEGON.name);
    expect(options[1]).toHaveTextContent(ALICENT.name);
    expect(options[2]).toHaveTextContent(DAEMON.name);
    expect(options[3]).toHaveTextContent(RHAENYRA.name);
  });

  it("marks the map center and how many steps every other character stands from it", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    await openSearch();
    const rhaenyra = screen.getByRole("option", { name: /Rhaenyra Targaryen/ });
    const daemon = screen.getByRole("option", { name: /Daemon Targaryen/ });
    const aegon = screen.getByRole("option", { name: /Aegon II Targaryen/ });

    expect(within(rhaenyra).getByText(personCopy.root)).toBeInTheDocument();
    expect(within(daemon).getByText(translatePerson("hops", { count: 1 }))).toBeInTheDocument();
    expect(within(aegon).getByText(translatePerson("hops", { count: 2 }))).toBeInTheDocument();
  });

  it("narrows the results to the names that hold the typed text", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.label }), "targaryen");

    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.queryByRole("option", { name: /Alicent Hightower/ })).not.toBeInTheDocument();
  });

  it("says the map holds no match when nothing on it matches the typed text", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    const results = await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.label }), "Baela");

    expect(await within(results).findByText(copy.empty)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("announces that the map holds no match when nothing on it matches the typed text", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.label }), "Baela");

    expect(screen.getByRole("status")).toHaveTextContent(copy.empty);
  });

  it("falls silent again once the typed text matches a character on the map", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    await openSearch();
    const search = screen.getByRole("combobox", { name: copy.label });
    await userEvent.type(search, "Baela");
    await userEvent.clear(search);
    await userEvent.type(search, "daemon");

    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("caps the typed text at the shared genealogy search length", async () => {
    renderWithProviders(<GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={vi.fn()} />);

    await openSearch();

    expect(screen.getByRole("combobox", { name: copy.label })).toHaveAttribute(
      "maxlength",
      String(GENEALOGY_SEARCH.maxQueryLength),
    );
  });

  it("hands the first result over on Enter once the search has closed back on its trigger", async () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={onSelect} />,
    );
    const trigger = screen.getByRole("button", { name: copy.trigger });

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.label }), "daemon");
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(onSelect).toHaveBeenCalledExactlyOnceWith(DAEMON.id));
    expect(trigger).toHaveFocus();
  });

  it("closes on Escape back on its trigger without handing anyone over", async () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={onSelect} />,
    );
    const trigger = screen.getByRole("button", { name: copy.trigger });

    await openSearch();
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("follows the map when its characters change while the search is open", async () => {
    const onSelect = vi.fn();
    const view = renderWithProviders(
      <GraphPersonMapSearchPopover characters={CHARACTERS} onSelect={onSelect} />,
    );

    await openSearch();
    view.rerender(
      <GraphPersonMapSearchPopover characters={CHARACTERS_WITH_JACAERYS} onSelect={onSelect} />,
    );

    expect(await screen.findByRole("option", { name: /Jacaerys Velaryon/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Alicent Hightower/ })).not.toBeInTheDocument();
  });

  it("hands nobody over when the picked character leaves the map before the search closes", async () => {
    const onSelect = vi.fn();
    renderWithProviders(<MapThatDropsDaemonOnEnter onSelect={onSelect} />);
    const trigger = screen.getByRole("button", { name: copy.trigger });

    await openSearch();
    await userEvent.type(screen.getByRole("combobox", { name: copy.label }), "daemon");
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("GraphPersonMapSearchDialog", () => {
  it("closes before it hands the picked character over and returns the focus", async () => {
    const settled = vi.fn();
    renderWithProviders(
      <MapSearchDialogHost
        onOpenChange={(open) => settled("openChange", open)}
        onSelect={(characterId) => settled("select", characterId)}
      />,
    );

    await userEvent.click(await screen.findByRole("option", { name: /Daemon Targaryen/ }));

    await waitFor(() => expect(settled).toHaveBeenCalledTimes(2));
    expect(settled.mock.calls).toEqual([
      ["openChange", false],
      ["select", DAEMON.id],
    ]);
    expect(screen.getByRole("button", { name: RETURN_FOCUS_LABEL })).toHaveFocus();
  });

  it("returns the focus to the given element on Escape without handing anyone over", async () => {
    const onSelect = vi.fn();
    renderWithProviders(<MapSearchDialogHost onOpenChange={vi.fn()} onSelect={onSelect} />);

    await screen.findByRole("dialog", { name: copy.trigger });
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: RETURN_FOCUS_LABEL })).toHaveFocus(),
    );
    expect(onSelect).not.toHaveBeenCalled();
  });
});
