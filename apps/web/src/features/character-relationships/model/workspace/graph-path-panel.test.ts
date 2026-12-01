import type { CharacterRelationshipPathView } from "@app/shared";

import { describe, expect, it } from "vitest";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../relationships.fixtures";
import { resolveGraphPathPanel } from "./graph-path-panel";

const GERALT = makeRelationshipGraphNode(RELATIONSHIP_FIXTURE.geralt);
const CIRI = makeRelationshipGraphNode(RELATIONSHIP_FIXTURE.ciri);
const YENNEFER = makeRelationshipGraphNode(RELATIONSHIP_FIXTURE.yennefer);

const GERALT_GUARDS_CIRI = makeRelationshipGraphEdge({
  id: "e1e1e1e1-0000-4000-8000-000000000011",
  source: GERALT.id,
  target: CIRI.id,
});

const YENNEFER_MENTORS_CIRI = makeRelationshipGraphEdge({
  id: "e2e2e2e2-0000-4000-8000-000000000012",
  source: YENNEFER.id,
  target: CIRI.id,
  type: "mentor_of",
});

const PATH: CharacterRelationshipPathView = {
  edges: [GERALT_GUARDS_CIRI, YENNEFER_MENTORS_CIRI],
  found: true,
  fromId: GERALT.id,
  nodes: [GERALT, CIRI, YENNEFER],
  toId: YENNEFER.id,
};

const GERALT_TO_CIRI: CharacterRelationshipPathView = {
  ...PATH,
  edges: [GERALT_GUARDS_CIRI],
  nodes: [GERALT, CIRI],
  toId: CIRI.id,
};

describe("resolveGraphPathPanel", () => {
  it("shows nothing when no panel is open", () => {
    expect(resolveGraphPathPanel({ panel: null, path: PATH })).toBeNull();
  });

  it("shows the help without a path", () => {
    expect(resolveGraphPathPanel({ panel: { kind: "help" }, path: null })).toEqual({
      kind: "help",
    });
  });

  it("shows the selected character of the path", () => {
    expect(
      resolveGraphPathPanel({ panel: { kind: "character", nodeId: CIRI.id }, path: PATH }),
    ).toEqual({ kind: "character", node: CIRI });
  });

  it("shows the selected step with the names of its source and target", () => {
    expect(
      resolveGraphPathPanel({ panel: { edgeId: GERALT_GUARDS_CIRI.id, kind: "step" }, path: PATH }),
    ).toEqual({
      edge: GERALT_GUARDS_CIRI,
      kind: "step",
      names: { source: "Ґеральт", target: "Цірі" },
    });
  });

  it("names the real source first when the path walks the step against its arrow", () => {
    expect(
      resolveGraphPathPanel({
        panel: { edgeId: YENNEFER_MENTORS_CIRI.id, kind: "step" },
        path: PATH,
      }),
    ).toEqual({
      edge: YENNEFER_MENTORS_CIRI,
      kind: "step",
      names: { source: "Єнніфер", target: "Цірі" },
    });
  });

  it("drops a character that is no longer on the path", () => {
    expect(
      resolveGraphPathPanel({
        panel: { kind: "character", nodeId: YENNEFER.id },
        path: GERALT_TO_CIRI,
      }),
    ).toBeNull();
  });

  it("drops a step that is no longer on the path", () => {
    expect(
      resolveGraphPathPanel({
        panel: { edgeId: YENNEFER_MENTORS_CIRI.id, kind: "step" },
        path: GERALT_TO_CIRI,
      }),
    ).toBeNull();
  });

  it("drops a selected character when there is no path", () => {
    expect(
      resolveGraphPathPanel({ panel: { kind: "character", nodeId: CIRI.id }, path: null }),
    ).toBeNull();
  });

  it("drops a selected step when there is no path", () => {
    expect(
      resolveGraphPathPanel({ panel: { edgeId: GERALT_GUARDS_CIRI.id, kind: "step" }, path: null }),
    ).toBeNull();
  });
});
