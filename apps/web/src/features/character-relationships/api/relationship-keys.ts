import type { Nullable, RelationshipDirectionality } from "@app/shared";

import type { BookCharactersControllerListSort } from "@/shared/api/generated/model";

import { characterKeys } from "@/features/characters/api/character-keys";

import type { RelationshipGraphCriteria } from "../model/relationship-graph-criteria";
import type { RelationshipGraphPathQuery } from "../model/relationship-graph-path";
import type { RelationshipGraphLayoutKey } from "../model/relationship-graph-scope";
import type { RelationshipListCriteria } from "../model/relationship-list-query";
import type { OwnedRelationshipsFilter } from "../model/relationship-owner";
import type { RelationshipReveal } from "../model/relationship-reveal";
import type { RelationshipScopeKey } from "../model/relationship-scope";
import type {
  GraphReaderKey,
  GraphWorkspacePathRequest,
  GraphWorkspaceSceneRequest,
} from "../model/workspace/graph-workspace-request";

const RELATIONSHIP_KEY_ROOTS = {
  customTypes: "/api/character-relationship-custom-types",
  relationships: "/api/character-relationships",
  roleSuggestions: "/api/character-relationship-role-suggestions",
} as const;

const RELATIONSHIPS_ROOT = RELATIONSHIP_KEY_ROOTS.relationships;

const RELATIONSHIP_KEY_SEGMENTS = {
  details: "details",
  editable: "editable",
  graph: "graph",
  graphLayout: "graph-layout",
  groups: "groups",
  list: "list",
  owned: "owned",
  pair: "pair",
  path: "path",
  roster: "relationship-roster",
  workspace: "workspace",
} as const;

type GraphWorkspaceQueryRequest =
  | GraphWorkspacePathRequest
  | GraphWorkspaceSceneRequest
  | { characterId: string; kind: "endpoint" };

export const relationshipKeys = {
  all: [RELATIONSHIPS_ROOT] as const,
  customTypes: ({
    directionality,
    term,
  }: {
    directionality: Nullable<RelationshipDirectionality>;
    term: string;
  }) => [RELATIONSHIP_KEY_ROOTS.customTypes, directionality, term] as const,
  details: ({
    relationshipId,
    reveal,
    scopeKey,
  }: {
    relationshipId: string;
    reveal: RelationshipReveal;
    scopeKey: RelationshipScopeKey;
  }) =>
    [
      RELATIONSHIPS_ROOT,
      RELATIONSHIP_KEY_SEGMENTS.details,
      relationshipId,
      scopeKey,
      reveal,
    ] as const,
  dictionaries: {
    customTypes: [RELATIONSHIP_KEY_ROOTS.customTypes] as const,
    roleSuggestions: [RELATIONSHIP_KEY_ROOTS.roleSuggestions] as const,
  },
  editable: (relationshipId: string) =>
    [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.editable, relationshipId] as const,
  graph: ({
    criteria,
    scopeKey,
  }: {
    criteria: RelationshipGraphCriteria;
    scopeKey: RelationshipScopeKey;
  }) => [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.graph, scopeKey, criteria] as const,
  graphLayout: (layoutKey: RelationshipGraphLayoutKey) =>
    [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.graphLayout, layoutKey] as const,
  graphScope: [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.graph] as const,
  groups: ({
    criteria,
    scopeKey,
  }: {
    criteria: RelationshipListCriteria;
    scopeKey: RelationshipScopeKey;
  }) => [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.groups, scopeKey, criteria] as const,
  list: ({
    criteria,
    scopeKey,
  }: {
    criteria: RelationshipListCriteria;
    scopeKey: RelationshipScopeKey;
  }) => [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.list, scopeKey, criteria] as const,
  owned: ({ filter, purpose }: { filter: OwnedRelationshipsFilter; purpose: "list" | "match" }) =>
    [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.owned, purpose, filter] as const,
  pair: ({
    participantAId,
    participantBId,
  }: {
    participantAId: Nullable<string>;
    participantBId: Nullable<string>;
  }) =>
    [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.pair, participantAId, participantBId] as const,
  path: (pathQuery: RelationshipGraphPathQuery) =>
    [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.path, pathQuery] as const,
  roleSuggestions: (term: string) => [RELATIONSHIP_KEY_ROOTS.roleSuggestions, term] as const,
  roster: ({
    bookId,
    sort,
    term,
  }: {
    bookId: Nullable<string>;
    sort: BookCharactersControllerListSort;
    term: string;
  }) =>
    [
      ...characterKeys.allBookRostersScope(),
      bookId,
      RELATIONSHIP_KEY_SEGMENTS.roster,
      sort,
      term,
    ] as const,
  workspace: ({
    bookId,
    reader,
    request,
  }: {
    bookId: string;
    reader: GraphReaderKey;
    request: GraphWorkspaceQueryRequest;
  }) => [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.workspace, bookId, reader, request] as const,
  workspaceScope: [RELATIONSHIPS_ROOT, RELATIONSHIP_KEY_SEGMENTS.workspace] as const,
};
