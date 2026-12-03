import type { CharacterGraphNodeView, RelationshipType } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphPersonNearestItem } from "./graph-person-character-details";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphPersonCharacterDetails } from "./graph-person-character-details";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const person = messages.relationships.workspace.panel.person;

const character = messages.relationships.workspace.panel.character;

const importance = messages.characters.importance;

const typeNames = messages.relationships.types;

const translatePerson = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.panel.person",
});

const translateCharacter = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.panel.character",
});

const translateReverse = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.reverseTypes",
});

const NODE = makeRelationshipGraphNode({ importance: "central" });

const COUNTER_TEXT = "На карті: 72 персонажі · 130 пар · 136 зв’язків";

const NEAREST = Array.from({ length: 5 }, (_, index): GraphPersonNearestItem => ({
  connectionId: `connection-${index}`,
  other: makeRelationshipGraphNode({ id: `neighbor-${index}`, name: `Neighbor ${index + 1}` }),
  roles: [{ category: "family", kind: "type", type: "ward_of" }],
  semantics: {
    direction: { kind: "symmetric" },
    maskedCount: 0,
    relationshipCount: 1,
    singleEdge: makeRelationshipGraphEdge({
      id: `edge-${index}`,
      source: NODE.id,
      target: `neighbor-${index}`,
    }),
    tone: "family",
    visibleTypes: ["guardian_of"],
  },
}));

const CHILD = makeRelationshipGraphNode({ id: "child-aegon", name: "Aegon III" });

const MOTHER = makeRelationshipGraphNode({
  gender: "female",
  id: "mother-aemma",
  name: "Aemma Arryn",
});

const SON = makeRelationshipGraphNode({ gender: "male", id: "son-jacaerys", name: "Jacaerys" });

const HALF_BROTHER = makeRelationshipGraphNode({
  gender: "male",
  id: "half-brother-aegon",
  name: "Aegon II Targaryen",
});

const GODMOTHER = makeRelationshipGraphNode({
  gender: "female",
  id: "godmother-rhaenys",
  name: "Rhaenys Targaryen",
});

const SUSPECT = makeRelationshipGraphNode({ id: "suspect-larys", name: "Larys Strong" });

function detailsElement(
  overrides: Partial<ComponentProps<typeof GraphPersonCharacterDetails>> = {},
) {
  return (
    <GraphPersonCharacterDetails
      bookId={RELATIONSHIP_FIXTURE.book.id}
      branch={null}
      counterText={COUNTER_TEXT}
      hop={2}
      isPartial={false}
      isRoot={false}
      mapCharacters={6}
      nearest={NEAREST}
      node={NODE}
      onFindPath={vi.fn()}
      onMakeCenter={vi.fn()}
      onOpenConnection={vi.fn()}
      reach={{ neighbors: 5, relationships: 7 }}
      {...overrides}
    />
  );
}

function nearestRows() {
  return screen.getAllByRole("button", { name: /Neighbor/ });
}

function neighborNearest(
  other: CharacterGraphNodeView,
  roles: GraphPersonNearestItem["roles"],
  visibleTypes: RelationshipType[],
): GraphPersonNearestItem {
  return {
    connectionId: `connection-${other.id}`,
    other,
    roles,
    semantics: {
      direction: { kind: "symmetric" },
      maskedCount: 0,
      relationshipCount: visibleTypes.length,
      singleEdge: null,
      tone: "family",
      visibleTypes,
    },
  };
}

async function openCountingNote(name: string) {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("dialog", { name });
}

function parentEdgeNearest(roles: GraphPersonNearestItem["roles"]): GraphPersonNearestItem {
  return {
    connectionId: "connection-child",
    other: CHILD,
    roles,
    semantics: {
      direction: { kind: "directed", sourceId: NODE.id, targetId: CHILD.id },
      maskedCount: 0,
      relationshipCount: 1,
      singleEdge: makeRelationshipGraphEdge({
        id: "edge-child",
        source: NODE.id,
        target: CHILD.id,
        type: "biological_parent_of",
      }),
      tone: "family",
      visibleTypes: ["biological_parent_of"],
    },
  };
}

function renderDetails(
  overrides: Partial<ComponentProps<typeof GraphPersonCharacterDetails>> = {},
) {
  return renderWithProviders(detailsElement(overrides));
}

describe("GraphPersonCharacterDetails", () => {
  it("previews 3 of 5 nearest connections behind a collapsed show-all toggle", () => {
    renderDetails();

    expect(nearestRows()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Neighbor 4/ })).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: translatePerson("nearestAll", { count: 5 }) }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("lists all 5 nearest connections after the toggle and offers to collapse them", async () => {
    renderDetails();

    await userEvent.click(
      screen.getByRole("button", { name: translatePerson("nearestAll", { count: 5 }) }),
    );

    expect(nearestRows()).toHaveLength(5);
    expect(screen.getByRole("button", { name: person.nearestLess })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("shows 3 nearest connections without a toggle when there are no more", () => {
    renderDetails({ nearest: NEAREST.slice(0, 3) });

    const section = screen.getByRole("region", { name: person.nearest });
    expect(nearestRows()).toHaveLength(3);
    expect(within(section).queryByRole("button", { expanded: false })).not.toBeInTheDocument();
    expect(within(section).queryByRole("button", { expanded: true })).not.toBeInTheDocument();
  });

  it("opens the clicked nearest connection by its id", async () => {
    const onOpenConnection = vi.fn();
    renderDetails({ onOpenConnection });

    await userEvent.click(screen.getByRole("button", { name: /Neighbor 2/ }));

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith("connection-1");
  });

  it("names a nearest child by the child role instead of the stored parent type", () => {
    renderDetails({
      nearest: [
        parentEdgeNearest([{ category: "family", kind: "type", type: "biological_child_of" }]),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", { label: "Дитина", name: CHILD.displayName }),
    });
    expect(within(row).getByText("Дитина")).toBeInTheDocument();
    expect(within(row).queryByText("Батько чи мати")).not.toBeInTheDocument();
  });

  it("names a nearest character by the manual label of their side", () => {
    renderDetails({
      nearest: [parentEdgeNearest([{ category: "family", kind: "label", text: "Син" }])],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", { label: "Син", name: CHILD.displayName }),
    });
    expect(within(row).getByText("Син")).toBeInTheDocument();
  });

  it("names a female nearest parent as mother", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          MOTHER,
          [{ category: "family", kind: "type", type: "biological_parent_of" }],
          ["biological_parent_of"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", { label: "Мати", name: MOTHER.displayName }),
    });
    expect(within(row).getByText("Мати")).toBeInTheDocument();
  });

  it("names a male nearest child as son", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          SON,
          [{ category: "family", kind: "type", type: "biological_child_of" }],
          ["biological_parent_of"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", { label: "Син", name: SON.displayName }),
    });
    expect(within(row).getByText("Син")).toBeInTheDocument();
  });

  it("shows a half brother who is also an enemy as two chips and the shared parent hint", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          HALF_BROTHER,
          [
            { category: "family", kind: "type", type: "half_sibling_of" },
            { category: "conflict", kind: "type", type: "enemy_of" },
          ],
          ["half_sibling_of", "enemy_of"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", {
        label: "Брат. Один спільний із батьків, Ворог",
        name: HALF_BROTHER.displayName,
      }),
    });
    expect(within(row).getByText("Брат")).toBeInTheDocument();
    expect(within(row).getByText("Ворог")).toBeInTheDocument();
    expect(within(row).getByText("Один спільний із батьків")).toBeInTheDocument();
  });

  it("keeps the manual label of a female neighbour instead of her gendered role", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          GODMOTHER,
          [{ category: "family", kind: "label", text: "Хрещена" }],
          ["biological_parent_of"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", { label: "Хрещена", name: GODMOTHER.displayName }),
    });
    expect(within(row).getByText("Хрещена")).toBeInTheDocument();
    expect(within(row).queryByText("Мати")).not.toBeInTheDocument();
  });

  it("lists a hidden role after the visible ones as masked", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          MOTHER,
          [{ kind: "hidden" }, { category: "family", kind: "type", type: "biological_parent_of" }],
          ["biological_parent_of"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", { label: "Мати, Приховано", name: MOTHER.displayName }),
    });
    expect(within(row).getByText("Приховано")).toBeInTheDocument();
  });

  it("names a neighbour the character distrusts by the reverse role of the type", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          SUSPECT,
          [{ category: "social", kind: "targetSide", type: "distrusts" }],
          ["distrusts"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", {
        label: translateReverse("distrusts"),
        name: SUSPECT.displayName,
      }),
    });
    expect(within(row).getByText(translateReverse("distrusts"))).toBeInTheDocument();
  });

  it("shows a distrusted ally as a reverse role chip and an ally chip", () => {
    renderDetails({
      nearest: [
        neighborNearest(
          SUSPECT,
          [
            { category: "social", kind: "targetSide", type: "distrusts" },
            { category: "social", kind: "type", type: "ally_of" },
          ],
          ["distrusts", "ally_of"],
        ),
      ],
    });

    const row = screen.getByRole("button", {
      name: translatePerson("openPair", {
        label: `${translateReverse("distrusts")}, ${typeNames.ally_of}`,
        name: SUSPECT.displayName,
      }),
    });
    expect(within(row).getByText(translateReverse("distrusts"))).toBeInTheDocument();
    expect(within(row).getByText(typeNames.ally_of)).toBeInTheDocument();
  });

  it("pairs each map counter with its pluralized term", () => {
    renderDetails();

    const stats = screen.getByRole("region", { name: person.stats.label });
    const terms = within(stats).getAllByRole("term");
    const definitions = within(stats).getAllByRole("definition");
    expect(terms.map((term) => term.textContent)).toEqual([
      translatePerson("stats.neighbors", { count: 5 }),
      translatePerson("stats.relationships", { count: 7 }),
      translatePerson("stats.characters", { count: 6 }),
    ]);
    expect(definitions.map((definition) => definition.textContent)).toEqual(["5", "7", "6"]);
  });

  it("keeps the counting note behind an info toggle instead of under the counters", async () => {
    renderDetails();

    expect(screen.queryByText(person.stats.explain.multiple)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: person.stats.about }));

    expect(await screen.findByText(person.stats.explain.multiple)).toBeVisible();
  });

  it("heads the counting note with its title and the map counters", async () => {
    renderDetails();

    const note = await openCountingNote(person.stats.about);

    const lines = within(note).getAllByRole("paragraph");
    expect(lines.map((line) => line.textContent)).toEqual([person.stats.about, COUNTER_TEXT]);
  });

  it("leaves the counter line out of the counting note when no counters are known", async () => {
    renderDetails({ counterText: null });

    const note = await openCountingNote(person.stats.about);

    const lines = within(note).getAllByRole("paragraph");
    expect(lines.map((line) => line.textContent)).toEqual([person.stats.about]);
  });

  it("defines characters, pairs and relationships in the counting note", async () => {
    renderDetails();

    const note = await openCountingNote(person.stats.about);

    const terms = within(note).getAllByRole("term");
    const definitions = within(note).getAllByRole("definition");
    expect(terms.map((term) => term.textContent)).toEqual([
      person.stats.explain.characters.term,
      person.stats.explain.pairs.term,
      person.stats.explain.relationships.term,
    ]);
    expect(definitions.map((definition) => definition.textContent)).toEqual([
      person.stats.explain.characters.text,
      person.stats.explain.pairs.text,
      person.stats.explain.relationships.text,
    ]);
  });

  it("ends the counting note with notes on multiple, primary and focused lines", async () => {
    renderDetails();

    const note = await openCountingNote(person.stats.about);

    const notes = within(note).getAllByRole("listitem");
    expect(notes.map((item) => item.textContent)).toEqual([
      person.stats.explain.multiple,
      person.stats.explain.primary,
      person.stats.explain.focus,
    ]);
  });

  it("warns behind a renamed info toggle that a partial map undercounts", async () => {
    renderDetails({ isPartial: true });

    expect(screen.queryByRole("button", { name: person.stats.about })).not.toBeInTheDocument();
    const note = await openCountingNote(person.stats.aboutPartial);

    const lines = within(note).getAllByRole("paragraph");
    expect(lines.map((line) => line.textContent)).toEqual([
      person.stats.about,
      COUNTER_TEXT,
      person.stats.partial,
    ]);
  });

  it("titles the panel with the character name", () => {
    renderDetails();

    expect(screen.getByRole("heading", { name: NODE.displayName })).toBeInTheDocument();
  });

  it("badges the map center and hides the make-center action", () => {
    renderDetails({ hop: 0, isRoot: true, onMakeCenter: null });

    expect(screen.getByText(person.root)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: person.makeCenter })).not.toBeInTheDocument();
  });

  it("offers a non-center character the make-center action instead of the badge", async () => {
    const onMakeCenter = vi.fn();
    renderDetails({ onMakeCenter });

    await userEvent.click(screen.getByRole("button", { name: person.makeCenter }));

    expect(onMakeCenter).toHaveBeenCalledOnce();
    expect(screen.queryByText(person.root)).not.toBeInTheDocument();
  });

  it("shows the importance of a central character", () => {
    renderDetails();

    expect(
      screen.getByText(translatePerson("importance", { label: importance.central })),
    ).toBeInTheDocument();
  });

  it("shows no importance badge when importance is not specified", () => {
    renderDetails({ node: makeRelationshipGraphNode({ importance: "not_specified" }) });

    expect(
      screen.queryByText(translatePerson("importance", { label: importance.not_specified })),
    ).not.toBeInTheDocument();
  });

  it.each([
    { hop: 1, text: "1 крок від центру" },
    { hop: 2, text: "2 кроки від центру" },
    { hop: 5, text: "5 кроків від центру" },
  ])("says a non-center character is $text", ({ hop, text }) => {
    renderDetails({ hop });

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("shows no distance from the center on the map center", () => {
    renderDetails({ hop: 0, isRoot: true, onMakeCenter: null });

    expect(screen.queryByText(/від центру/)).not.toBeInTheDocument();
  });

  it("finds the path from a non-center character", async () => {
    const onFindPath = vi.fn();
    renderDetails({ onFindPath });

    await userEvent.click(screen.getByRole("button", { name: person.findPath }));

    expect(onFindPath).toHaveBeenCalledOnce();
  });

  it("counts the characters a collapsed branch hides", () => {
    renderDetails({ branch: { count: 4, expanded: false, onToggle: vi.fn() } });

    expect(
      within(screen.getByRole("region", { name: character.collapsedTitle })).getByText(
        translateCharacter("collapsedHidden", { count: 4 }),
      ),
    ).toBeInTheDocument();
  });

  it("explains that characters reached through other open branches stay on the map", () => {
    renderDetails({ branch: { count: 4, expanded: false, onToggle: vi.fn() } });

    expect(
      within(screen.getByRole("region", { name: character.collapsedTitle })).getByText(
        character.branchNote,
      ),
    ).toBeInTheDocument();
  });

  it("expands a collapsed branch from the panel", async () => {
    const onToggle = vi.fn();
    renderDetails({ branch: { count: 4, expanded: false, onToggle } });

    await userEvent.click(screen.getByRole("button", { name: character.expand }));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("leaves the hidden count out of a collapsed branch whose characters stay on the map", () => {
    renderDetails({ branch: { count: 0, expanded: false, onToggle: vi.fn() } });

    expect(
      screen.queryByText(translateCharacter("collapsedHidden", { count: 0 })),
    ).not.toBeInTheDocument();
  });

  it("still expands a collapsed branch whose characters stay on the map", async () => {
    const onToggle = vi.fn();
    renderDetails({ branch: { count: 0, expanded: false, onToggle } });

    await userEvent.click(screen.getByRole("button", { name: character.expand }));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("offers no collapse action on a collapsed branch", () => {
    renderDetails({ branch: { count: 4, expanded: false, onToggle: vi.fn() } });

    expect(screen.queryByRole("button", { name: character.collapse })).not.toBeInTheDocument();
  });

  it("collapses an expanded branch from the panel", async () => {
    const onToggle = vi.fn();
    renderDetails({ branch: { count: 3, expanded: true, onToggle } });

    await userEvent.click(screen.getByRole("button", { name: character.collapse }));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("shows no collapsed branch block on an expanded branch", () => {
    renderDetails({ branch: { count: 3, expanded: true, onToggle: vi.fn() } });

    expect(
      screen.queryByRole("region", { name: character.collapsedTitle }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { after: character.expand, before: character.collapse, expanded: true },
    { after: character.collapse, before: character.expand, expanded: false },
  ])(
    "keeps focus on the branch action when its label flips from $before to $after",
    async ({ after, before, expanded }) => {
      const branch = { count: 3, expanded, onToggle: vi.fn() };
      const view = renderDetails({ branch });
      const action = screen.getByRole("button", { name: before });

      await userEvent.click(action);
      view.rerender(detailsElement({ branch: { ...branch, expanded: !expanded } }));

      expect(screen.getByRole("button", { name: after })).toBe(action);
      expect(action).toHaveFocus();
    },
  );

  it("offers no branch action on a character without a branch", () => {
    renderDetails({ branch: null });

    expect(screen.queryByRole("button", { name: character.expand })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: character.collapse })).not.toBeInTheDocument();
  });
});
