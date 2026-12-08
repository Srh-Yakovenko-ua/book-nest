import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type {
  RelationshipCreateExistingBlock,
  RelationshipPairQueryState,
} from "./use-relationship-create-existing";

import { toRelationshipEditOthersBlock, toRelationshipEditPair } from "./relationship-edit-others";
import {
  makeEditableRelationship,
  makeRelationshipEdge,
  makeRelationshipListItem,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";

type MissingPairCase = {
  block: Partial<RelationshipCreateExistingBlock>;
  name: string;
  query: Partial<RelationshipPairQueryState>;
};

const STORED = makeEditableRelationship();

function othersBlock(
  query: Partial<RelationshipPairQueryState>,
): Nullable<RelationshipCreateExistingBlock> {
  return toRelationshipEditOthersBlock({
    editedRelationshipId: STORED.id,
    pair: toRelationshipEditPair(STORED),
    query: {
      data: undefined,
      errorUpdateCount: 0,
      refetch: () => Promise.resolve(),
      status: "pending",
      ...query,
    },
  });
}

function pairItem(id: string): CharacterRelationshipListItemView {
  return makeRelationshipListItem({ relationship: makeRelationshipEdge({ id }) });
}

function retryOf(block: Nullable<RelationshipCreateExistingBlock>): () => void {
  if (block?.kind !== "failed") throw new Error("The pair block did not fail");
  return block.onRetry;
}

describe("toRelationshipEditOthersBlock", () => {
  it("R08 lists the other relationships of the pair without the one being edited", () => {
    const others = [pairItem("rel-2"), pairItem("rel-3")];

    expect(othersBlock({ data: [pairItem(STORED.id), ...others], status: "success" })).toEqual({
      editableBookId: null,
      identity: null,
      items: others,
      kind: "records",
      participantAId: RELATIONSHIP_FIXTURE.geralt.id,
      selectedBookId: null,
    });
  });

  it("R08 reads a pair that holds only the edited relationship as empty", () => {
    expect(othersBlock({ data: [pairItem(STORED.id)], status: "success" })).toEqual({
      kind: "empty",
    });
  });

  it.each<MissingPairCase>([
    { block: { kind: "pending" }, name: "while the pair loads", query: {} },
    {
      block: { kind: "failed", status: "error" },
      name: "after the pair failed to load",
      query: { status: "error" },
    },
    {
      block: { kind: "failed", status: "retrying" },
      name: "while the pair retries after an error",
      query: { errorUpdateCount: 1 },
    },
  ])("R08 never reads a missing pair as zero others $name", ({ block, query }) => {
    expect(othersBlock(query)).toMatchObject(block);
  });

  it("R08 retries the pair query from the failed block", () => {
    const refetch = vi.fn(() => Promise.resolve());

    retryOf(othersBlock({ refetch, status: "error" }))();

    expect(refetch).toHaveBeenCalledOnce();
  });
});

describe("toRelationshipEditPair", () => {
  it("R08 pairs the stored source and target in their stored order", () => {
    const stored = makeEditableRelationship({
      sourceCharacterId: RELATIONSHIP_FIXTURE.ciri.id,
      targetCharacterId: RELATIONSHIP_FIXTURE.geralt.id,
    });

    expect(toRelationshipEditPair(stored)).toEqual({
      participantAId: RELATIONSHIP_FIXTURE.ciri.id,
      participantBId: RELATIONSHIP_FIXTURE.geralt.id,
    });
  });
});
