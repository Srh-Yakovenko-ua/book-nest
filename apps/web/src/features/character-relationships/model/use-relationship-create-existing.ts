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
import { toRelationshipCreateRuleCandidate } from "./relationship-create-semantics";
import { toRelationshipExistingActions } from "./relationship-existing-action";
import {
  findRelationshipPairMatches,
  toRelationshipCreateIdentity,
} from "./relationship-pair-match";
import { findRelationshipPairRuleFindings } from "./relationship-rule-findings";

export type RelationshipCreateDuplicate = {
  actions: readonly RelationshipExistingAction[];
};

export type RelationshipCreateExistingBlock =
  | {
      editableBookId: Nullable<string>;
      identity: Nullable<RelationshipIdentity>;
      items: readonly CharacterRelationshipListItemView[];
      kind: "records";
      participantAId: string;
      selectedBookId: Nullable<string>;
    }
  | { kind: "empty" }
  | { kind: "failed"; onRetry: () => void; status: RelationshipPairFailureStatus }
  | { kind: "pending" };

export type RelationshipPairFailureStatus = "error" | "retrying";

export type RelationshipPairQueryState = {
  data: readonly CharacterRelationshipListItemView[] | undefined;
  errorUpdateCount: number;
  refetch: () => Promise<unknown>;
  status: QueryStatus;
};

type UseRelationshipCreateExistingArgs = {
  bookId: Nullable<string>;
  edge: Nullable<RelationshipCreateEdge>;
  participantA: Nullable<RelationshipParticipant>;
  participantB: Nullable<RelationshipParticipant>;
  subject: RelationshipAuthoringSubject;
};

export function toRelationshipExistingBlock({
  pair,
  query,
  records,
}: {
  pair: Nullable<RelationshipPairIds>;
  query: RelationshipPairQueryState;
  records: {
    editableBookId: Nullable<string>;
    identity: Nullable<RelationshipIdentity>;
    selectedBookId: Nullable<string>;
  };
}): Nullable<RelationshipCreateExistingBlock> {
  if (pair === null) return null;
  if (query.data !== undefined) {
    if (query.data.length === 0) return { kind: "empty" };
    return { ...records, items: query.data, kind: "records", participantAId: pair.participantAId };
  }
  const failureStatus = toRelationshipPairFailureStatus(query);
  if (failureStatus === null) return { kind: "pending" };
  return { kind: "failed", onRetry: () => void query.refetch(), status: failureStatus };
}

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
  const pairItems = pairQuery.data ?? [];
  const matches = findRelationshipPairMatches({ identity, items: pairItems });
  const conflict = matches.find((item) => item.relationship.id === conflictId);
  const conflictActions: readonly RelationshipExistingAction[] =
    conflict === undefined
      ? []
      : toRelationshipExistingActions({ editableBookId, item: conflict, selectedBookId: bookId });
  const duplicate = toRelationshipCreateDuplicate({
    editableBookId,
    matches,
    selectedBookId: bookId,
  });
  const ruleFindings = findRelationshipPairRuleFindings({
    candidate: toRelationshipCreateRuleCandidate(edge),
    excludedRelationshipId: null,
    items: pairItems,
  });

  async function resolveDuplicate(savedEdge: RelationshipCreateEdge): Promise<boolean> {
    const { data } = await pairQuery.refetch();
    const [onlyMatch, ...otherMatches] = findRelationshipPairMatches({
      identity: toRelationshipCreateIdentity(savedEdge),
      items: data ?? [],
    });
    const isSingleMatch = onlyMatch !== undefined && otherMatches.length === 0;
    setConflictId(isSingleMatch ? onlyMatch.relationship.id : null);
    return onlyMatch !== undefined;
  }

  const block = toRelationshipExistingBlock({
    pair,
    query: pairQuery,
    records: { editableBookId, identity, selectedBookId: bookId },
  });

  return {
    block,
    clearConflict: () => setConflictId(null),
    conflictActions,
    duplicate,
    pairItems,
    resolveDuplicate,
    ruleFindings,
  };
}

function toRelationshipCreateDuplicate({
  editableBookId,
  matches,
  selectedBookId,
}: {
  editableBookId: Nullable<string>;
  matches: readonly CharacterRelationshipListItemView[];
  selectedBookId: Nullable<string>;
}): Nullable<RelationshipCreateDuplicate> {
  const [onlyMatch, ...otherMatches] = matches;
  if (onlyMatch === undefined) return null;
  if (otherMatches.length > 0) return { actions: [] };
  return {
    actions: toRelationshipExistingActions({ editableBookId, item: onlyMatch, selectedBookId }),
  };
}

function toRelationshipPairFailureStatus({
  errorUpdateCount,
  status,
}: {
  errorUpdateCount: number;
  status: QueryStatus;
}): Nullable<RelationshipPairFailureStatus> {
  if (status === "error") return "error";
  if (status === "pending" && errorUpdateCount > 0) return "retrying";
  return null;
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
