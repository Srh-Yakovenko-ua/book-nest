import type {
  CharacterRelationshipListItemView,
  Nullable,
  RelationshipIdentity,
  SafeRelationshipEdgeView,
} from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { RelationshipExistingActionHandler } from "../model/relationship-existing-action";

import {
  makeRelationshipEdge,
  makeRelationshipListItem,
  makeRelationshipParticipant,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipCreateExisting } from "./relationship-create-existing";

const copy = {
  existing: messages.relationships.editor.existing,
  retry: messages.common.retry,
  typeHidden: messages.relationships.card.typeHidden,
};

const translateExisting = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.existing",
});

const translateKinRole = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.kinRoles",
});

const translatePairTitle = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.pairTitles",
});

const PAIR_TITLE = {
  enemies: translatePairTitle("enemy_of"),
  friends: translatePairTitle("friend_of", { first: "other", second: "other" }),
  guardianAndWard: translatePairTitle("guardian_of", { first: "other", second: "other" }),
  halfBrotherAndSister: translatePairTitle("half_sibling_of", { first: "male", second: "female" }),
  mentorAndStudent: translatePairTitle("mentor_of", { first: "other", second: "other" }),
  motherAndSon: translatePairTitle("biological_parent_of", { first: "female", second: "male" }),
};

const MATCHED_GUARDIAN_CHIP = `${PAIR_TITLE.guardianAndWard} — ${copy.existing.match}`;

const HIDDEN_TYPE_LABEL = "Таємна присяга";

const RECORD = {
  enemy: pairRecord({
    category: "conflict",
    directionality: "symmetric",
    id: "rel-enemy",
    type: "enemy_of",
  }),
  friend: pairRecord({
    category: "social",
    directionality: "symmetric",
    id: "rel-friend",
    type: "friend_of",
  }),
  guardian: pairRecord({ id: "rel-guardian" }),
  halfSiblings: pairRecord({
    category: "family",
    directionality: "symmetric",
    id: "rel-half-siblings",
    source: makeRelationshipParticipant({ ...RELATIONSHIP_FIXTURE.ciri, gender: "female" }),
    target: makeRelationshipParticipant({ gender: "male" }),
    type: "half_sibling_of",
  }),
  hidden: pairRecord({
    customType: HIDDEN_TYPE_LABEL,
    directionality: "symmetric",
    id: "rel-hidden",
    type: "custom",
    typeHidden: true,
  }),
  mentor: pairRecord({ category: "mentorship", id: "rel-mentor", type: "mentor_of" }),
  mother: pairRecord({
    id: "rel-mother",
    source: makeRelationshipParticipant({ ...RELATIONSHIP_FIXTURE.yennefer, gender: "female" }),
    target: makeRelationshipParticipant({ gender: "male" }),
    type: "biological_parent_of",
  }),
};

const HALF_SIBLING_ROLE = {
  brother: translateKinRole("halfSibling", { gender: "male" }).toLocaleLowerCase("uk"),
  sister: translateKinRole("halfSibling", { gender: "female" }).toLocaleLowerCase("uk"),
};

const SIDE_ROLE = {
  ciriAsHalfSister: `${RELATIONSHIP_FIXTURE.ciri.name} — ${HALF_SIBLING_ROLE.sister}`,
  ciriAsWard: "Цірі — підопічний",
  geraltAsGuardian: "Ґеральт — опікун",
  geraltAsHalfBrother: `${RELATIONSHIP_FIXTURE.geralt.name} — ${HALF_SIBLING_ROLE.brother}`,
} as const;

const GUARDIAN_IDENTITY: RelationshipIdentity = {
  directionality: "directed",
  normalizedCustomType: null,
  sourceCharacterId: RELATIONSHIP_FIXTURE.geralt.id,
  targetCharacterId: RELATIONSHIP_FIXTURE.ciri.id,
  type: "guardian_of",
};

function chipTitled(scope: HTMLElement, title: string): HTMLElement {
  return within(scope).getByText(
    (_, element) => element?.getAttribute("data-slot") === "badge" && element.textContent === title,
  );
}

function listItemTexts(scope: HTMLElement) {
  return within(scope)
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

function pairRecord(edge: Partial<SafeRelationshipEdgeView>): CharacterRelationshipListItemView {
  return makeRelationshipListItem({ relationship: makeRelationshipEdge(edge) });
}

function recordsRegion(count: number) {
  return screen.getByRole("region", { name: translateExisting("summary", { count }) });
}

function renderRecords({
  identity = null,
  items,
  onOpenExisting,
  participantAId = RELATIONSHIP_FIXTURE.geralt.id,
}: {
  identity?: Nullable<RelationshipIdentity>;
  items: readonly CharacterRelationshipListItemView[];
  onOpenExisting?: RelationshipExistingActionHandler;
  participantAId?: string;
}) {
  return renderWithProviders(
    <RelationshipCreateExisting
      editableBookId={null}
      identity={identity}
      items={items}
      kind="records"
      onOpenExisting={onOpenExisting}
      onRetryFocusLost={vi.fn()}
      participantAId={participantAId}
      selectedBookId={null}
    />,
  );
}

function rowTitled(scope: HTMLElement, title: string): HTMLElement {
  const row = within(scope)
    .getAllByRole("listitem")
    .find((item) => within(item).queryByText(title) !== null);
  if (row === undefined) throw new Error(`No row is titled ${title}`);
  return row;
}

describe("RelationshipCreateExisting", () => {
  it("summarizes the pair as at most three pair title chips while folded", () => {
    renderRecords({ items: [RECORD.guardian, RECORD.friend, RECORD.enemy, RECORD.mentor] });

    const region = recordsRegion(4);

    expect(within(region).getByRole("heading", { level: 4 })).toHaveTextContent(
      translateExisting("summary", { count: 4 }),
    );
    expect(within(region).getByRole("button", { name: copy.existing.showAll })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(listItemTexts(region)).toEqual([
      PAIR_TITLE.guardianAndWard,
      PAIR_TITLE.friends,
      PAIR_TITLE.enemies,
      translateExisting("more", { count: 1 }),
    ]);
    expect(within(region).queryByText(RELATIONSHIP_FIXTURE.geralt.name)).not.toBeInTheDocument();
  });

  it("tones the matching chip as a warning and the others as outline while folded", () => {
    renderRecords({ identity: GUARDIAN_IDENTITY, items: [RECORD.friend, RECORD.guardian] });

    const region = recordsRegion(2);

    expect(chipTitled(region, MATCHED_GUARDIAN_CHIP)).toHaveAttribute("data-variant", "warning");
    expect(chipTitled(region, PAIR_TITLE.friends)).toHaveAttribute("data-variant", "outline");
  });

  it("names the match in the matching chip's text and leaves it out of the others while folded", () => {
    renderRecords({ identity: GUARDIAN_IDENTITY, items: [RECORD.friend, RECORD.guardian] });

    expect(listItemTexts(recordsRegion(2))).toEqual([MATCHED_GUARDIAN_CHIP, PAIR_TITLE.friends]);
  });

  it("unfolds every relationship into a titled row under a collapse toggle instead of the chips", async () => {
    renderRecords({ items: [RECORD.guardian, RECORD.friend, RECORD.enemy, RECORD.mentor] });
    const region = recordsRegion(4);

    await userEvent.click(within(region).getByRole("button", { name: copy.existing.showAll }));

    expect(within(region).getByRole("button", { name: copy.existing.hideAll })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(within(region).getByText(PAIR_TITLE.guardianAndWard)).toBeInTheDocument();
    expect(within(region).getByText(PAIR_TITLE.friends)).toBeInTheDocument();
    expect(within(region).getByText(PAIR_TITLE.enemies)).toBeInTheDocument();
    expect(within(region).getByText(PAIR_TITLE.mentorAndStudent)).toBeInTheDocument();
    expect(
      within(region).queryByText(translateExisting("more", { count: 1 })),
    ).not.toBeInTheDocument();
  });

  it("lists both side roles under a directed row and the mutual caption under friends", async () => {
    renderRecords({ items: [RECORD.guardian, RECORD.friend] });

    await userEvent.click(screen.getByRole("button", { name: copy.existing.showAll }));

    const region = recordsRegion(2);
    const guardianRow = rowTitled(region, PAIR_TITLE.guardianAndWard);
    const guardianRoles = listItemTexts(guardianRow);
    expect(guardianRoles).toHaveLength(2);
    expect(guardianRoles).toEqual(
      expect.arrayContaining([SIDE_ROLE.geraltAsGuardian, SIDE_ROLE.ciriAsWard]),
    );
    expect(within(guardianRow).queryByText(copy.existing.mutual)).not.toBeInTheDocument();
    const friendsRow = rowTitled(region, PAIR_TITLE.friends);
    expect(within(friendsRow).getByText(copy.existing.mutual)).toBeInTheDocument();
    expect(within(friendsRow).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("shows the mutual caption and no side roles under an enemies row", async () => {
    renderRecords({ items: [RECORD.enemy] });

    await userEvent.click(screen.getByRole("button", { name: copy.existing.showAll }));

    const enemiesRow = rowTitled(recordsRegion(1), PAIR_TITLE.enemies);
    expect(within(enemiesRow).getByText(copy.existing.mutual)).toBeInTheDocument();
    expect(within(enemiesRow).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("lists each half sibling by their own gender, with no mutual caption", async () => {
    renderRecords({ items: [RECORD.halfSiblings] });

    await userEvent.click(screen.getByRole("button", { name: copy.existing.showAll }));

    const halfSiblingsRow = rowTitled(recordsRegion(1), PAIR_TITLE.halfBrotherAndSister);
    const halfSiblingRoles = listItemTexts(halfSiblingsRow);
    expect(halfSiblingRoles).toHaveLength(2);
    expect(halfSiblingRoles).toEqual(
      expect.arrayContaining([SIDE_ROLE.geraltAsHalfBrother, SIDE_ROLE.ciriAsHalfSister]),
    );
    expect(within(halfSiblingsRow).queryByText(copy.existing.mutual)).not.toBeInTheDocument();
  });

  it("shows no side roles and no mutual caption under a row whose type is hidden", async () => {
    renderRecords({ items: [RECORD.hidden] });

    await userEvent.click(screen.getByRole("button", { name: copy.existing.showAll }));

    const hiddenRow = rowTitled(recordsRegion(1), copy.typeHidden);
    expect(within(hiddenRow).queryAllByRole("listitem")).toHaveLength(0);
    expect(within(hiddenRow).queryByText(copy.existing.mutual)).not.toBeInTheDocument();
  });

  it("offers the open action on the matching row only", async () => {
    const onOpenExisting = vi.fn<RelationshipExistingActionHandler>();
    renderRecords({
      identity: GUARDIAN_IDENTITY,
      items: [RECORD.friend, RECORD.guardian],
      onOpenExisting,
    });

    await userEvent.click(screen.getByRole("button", { name: copy.existing.showAll }));

    const region = recordsRegion(2);
    const matchRow = rowTitled(region, PAIR_TITLE.guardianAndWard);
    expect(within(matchRow).getByText(copy.existing.match)).toBeInTheDocument();
    expect(
      within(rowTitled(region, PAIR_TITLE.friends)).queryByRole("button"),
    ).not.toBeInTheDocument();

    await userEvent.click(
      within(matchRow).getByRole("button", { name: copy.existing.actions.openDetails }),
    );

    expect(onOpenExisting).toHaveBeenCalledExactlyOnceWith({
      bookId: null,
      kind: "openDetails",
      relationshipId: "rel-guardian",
    });
  });

  it("flags only the row that matches the relationship being created", async () => {
    renderRecords({ identity: GUARDIAN_IDENTITY, items: [RECORD.friend, RECORD.guardian] });

    await userEvent.click(screen.getByRole("button", { name: copy.existing.showAll }));

    const flaggedRows = within(recordsRegion(2))
      .getAllByRole("listitem")
      .filter((row) => within(row).queryByText(copy.existing.match) !== null);
    expect(
      flaggedRows.map((row) => within(row).queryByText(PAIR_TITLE.guardianAndWard) !== null),
    ).toEqual([true]);
  });

  it("keeps a hidden type's real label out of the chips and the rows", async () => {
    const { container } = renderRecords({ items: [RECORD.guardian, RECORD.hidden] });
    const region = recordsRegion(2);

    expect(listItemTexts(region)).toEqual([PAIR_TITLE.guardianAndWard, copy.typeHidden]);
    expect(container.innerHTML).not.toContain(HIDDEN_TYPE_LABEL);

    await userEvent.click(within(region).getByRole("button", { name: copy.existing.showAll }));

    expect(within(region).getByText(copy.typeHidden)).toBeInTheDocument();
    expect(container.innerHTML).not.toContain(HIDDEN_TYPE_LABEL);
  });

  it("titles a mother and her son by their genders in the chip and the row", async () => {
    renderRecords({ items: [RECORD.mother], participantAId: RELATIONSHIP_FIXTURE.yennefer.id });
    const region = recordsRegion(1);

    expect(listItemTexts(region)).toEqual([PAIR_TITLE.motherAndSon]);

    await userEvent.click(within(region).getByRole("button", { name: copy.existing.showAll }));

    expect(within(region).getByText(PAIR_TITLE.motherAndSon)).toBeInTheDocument();
  });

  it("shows no section when the pair has no relationships", () => {
    renderWithProviders(
      <RelationshipCreateExisting
        kind="empty"
        onOpenExisting={undefined}
        onRetryFocusLost={vi.fn()}
      />,
    );

    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it.each([{ kind: "empty" }, { kind: "pending" }] as const)(
    "keeps only a silent status, without a section or its divider, while the pair is $kind",
    (block) => {
      renderWithProviders(
        <RelationshipCreateExisting
          {...block}
          onOpenExisting={undefined}
          onRetryFocusLost={vi.fn()}
        />,
      );

      expect(screen.queryByRole("region")).not.toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    },
  );

  it("moves focus to the heading when a pressed retry gives way to the records", async () => {
    const view = renderWithProviders(
      <RelationshipCreateExisting
        kind="failed"
        onOpenExisting={undefined}
        onRetry={vi.fn()}
        onRetryFocusLost={vi.fn()}
        status="error"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: copy.retry }));

    view.rerender(
      <RelationshipCreateExisting
        editableBookId={null}
        identity={null}
        items={[RECORD.guardian]}
        kind="records"
        onOpenExisting={undefined}
        onRetryFocusLost={vi.fn()}
        participantAId={RELATIONSHIP_FIXTURE.geralt.id}
        selectedBookId={null}
      />,
    );

    expect(
      screen.getByRole("heading", { name: translateExisting("summary", { count: 1 }) }),
    ).toHaveFocus();
  });

  it("hands focus back to the form when a pressed retry gives way to an empty pair", async () => {
    const onRetryFocusLost = vi.fn();
    const view = renderWithProviders(
      <RelationshipCreateExisting
        kind="failed"
        onOpenExisting={undefined}
        onRetry={vi.fn()}
        onRetryFocusLost={onRetryFocusLost}
        status="error"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: copy.retry }));

    view.rerender(
      <RelationshipCreateExisting
        kind="empty"
        onOpenExisting={undefined}
        onRetryFocusLost={onRetryFocusLost}
      />,
    );

    expect(onRetryFocusLost).toHaveBeenCalledOnce();
  });

  it("offers a retry, not the empty wording, when the pair failed to load", async () => {
    const onRetry = vi.fn();
    renderWithProviders(
      <RelationshipCreateExisting
        kind="failed"
        onOpenExisting={undefined}
        onRetry={onRetry}
        onRetryFocusLost={vi.fn()}
        status="error"
      />,
    );

    const region = screen.getByRole("region", { name: copy.existing.title });
    expect(within(region).getByText(copy.existing.error)).toBeInTheDocument();
    expect(screen.queryByText(copy.existing.none)).not.toBeInTheDocument();

    await userEvent.click(within(region).getByRole("button", { name: copy.retry }));

    expect(onRetry).toHaveBeenCalledOnce();
  });
});
