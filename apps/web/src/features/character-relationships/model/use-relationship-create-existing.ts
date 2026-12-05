"use client";

import type {
  CharacterRelationshipListItemView,
  Nullable,
  RelationshipIdentity,
} from "@app/shared";
import type { QueryStatus } from "@tanstack/react-query";

import { useState } from "react";

import type { RelationshipPairIds } from "../api/use-relationship-pair";
import type { RelationshipAuthoringSubject } from "./relationship-authoring";
import type { RelationshipCreateEdge } from "./relationship-create-semantics";
import type { RelationshipExistingAction } from "./relationship-existing-action";
import type { RelationshipParticipant } from "./relationship-form-schema";

import { useRelationshipPair } from "../api/use-relationship-pair";
import { isRelationshipEditBookOption } from "./relationship-book-step";
import { toRelationshipExistingActions } from "./relationship-existing-action";
import {
  findRelationshipPairMatches,
  toRelationshipCreateIdentity,
} from "./relationship-pair-match";

export type RelationshipCreateExistingBlock = {
  editableBookId: Nullable<string>;
  identity: Nullable<RelationshipIdentity>;
  items: readonly CharacterRelationshipListItemView[] | undefined;
  onRetry: () => void;
  participantAId: string;
  selectedBookId: Nullable<string>;
  status: RelationshipPairLoadStatus;
};

type RelationshipPairLoadStatus = "error" | "pending" | "retrying" | "success";

type UseRelationshipCreateExistingArgs = {
  bookId: Nullable<string>;
  edge: Nullable<RelationshipCreateEdge>;
  participantA: Nullable<RelationshipParticipant>;
  participantB: Nullable<RelationshipParticipant>;
  subject: RelationshipAuthoringSubject;
};

export function useRelationshipCreateExisting({
  bookId,
  edge,
  participantA,
  participantB,
  subject,
}: UseRelationshipCreateExistingArgs) {
  const pair = toRelationshipPairIds({ participantA, participantB });
  const pairQuery = useRelationshipPair(pair);
  const [conflictId, setConflictId] = useState<Nullable<string>>(null);
  const identity = edge === null ? null : toRelationshipCreateIdentity(edge);
  const { bookOptions, scope } = subject;
  const editableBookId =
    bookId !== null && isRelationshipEditBookOption({ bookId, bookOptions, scope }) ? bookId : null;
  const conflict = findRelationshipPairMatches({ identity, items: pairQuery.data ?? [] }).find(
    (item) => item.relationship.id === conflictId,
  );
  const conflictActions: readonly RelationshipExistingAction[] =
    conflict === undefined
      ? []
      : toRelationshipExistingActions({ editableBookId, item: conflict, selectedBookId: bookId });

  async function resolveDuplicate(savedEdge: RelationshipCreateEdge) {
    const { data } = await pairQuery.refetch();
    const [onlyMatch, ...otherMatches] = findRelationshipPairMatches({
      identity: toRelationshipCreateIdentity(savedEdge),
      items: data ?? [],
    });
    const isSingleMatch = onlyMatch !== undefined && otherMatches.length === 0;
    setConflictId(isSingleMatch ? onlyMatch.relationship.id : null);
  }

  const block: Nullable<RelationshipCreateExistingBlock> =
    pair === null
      ? null
      : {
          editableBookId,
          identity,
          items: pairQuery.data,
          onRetry: () => void pairQuery.refetch(),
          participantAId: pair.participantAId,
          selectedBookId: bookId,
          status: toRelationshipPairLoadStatus(pairQuery),
        };

  return {
    block,
    clearConflict: () => setConflictId(null),
    conflictActions,
    resolveDuplicate,
  };
}

function toRelationshipPairIds({
  participantA,
  participantB,
}: {
  participantA: Nullable<RelationshipParticipant>;
  participantB: Nullable<RelationshipParticipant>;
}): Nullable<RelationshipPairIds> {
  if (participantA === null || participantB === null || participantA.id === participantB.id) {
    return null;
  }
  return { participantAId: participantA.id, participantBId: participantB.id };
}

function toRelationshipPairLoadStatus({
  errorUpdateCount,
  status,
}: {
  errorUpdateCount: number;
  status: QueryStatus;
}): RelationshipPairLoadStatus {
  if (status === "pending" && errorUpdateCount > 0) return "retrying";
  return status;
}
