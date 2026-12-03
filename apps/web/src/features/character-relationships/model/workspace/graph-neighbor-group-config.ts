import type { RelationshipCategory, RelationshipType } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import {
  Baby,
  Castle,
  EyeOff,
  GitFork,
  GraduationCap,
  Handshake,
  Heart,
  HeartHandshake,
  Shield,
  Sparkles,
  Swords,
  Tag,
  Users,
  UsersRound,
} from "lucide-react";

import type { GraphPairTone } from "./graph-person-semantics";

export type GraphNeighborGroupId =
  | "children"
  | "conflict"
  | "custom"
  | "guardianship"
  | "hierarchy"
  | "masked"
  | "mentorship"
  | "parents"
  | "relatives"
  | "romantic"
  | "siblings"
  | "social"
  | "spouses"
  | "supernatural";

type GraphNeighborGroupLook = {
  readonly icon: LucideIcon;
  readonly tone: GraphPairTone;
};

export const GRAPH_NEIGHBOR_GROUPS: {
  readonly categoryGroup: Readonly<Record<RelationshipCategory, GraphNeighborGroupId>>;
  readonly diagnosticGroup: GraphNeighborGroupId;
  readonly familyTypeGroup: Readonly<Partial<Record<RelationshipType, GraphNeighborGroupId>>>;
  readonly look: Readonly<Record<GraphNeighborGroupId, GraphNeighborGroupLook>>;
  readonly maskedGroup: GraphNeighborGroupId;
  readonly order: readonly GraphNeighborGroupId[];
} = {
  categoryGroup: {
    conflict: "conflict",
    custom: "custom",
    family: "relatives",
    hierarchy: "hierarchy",
    mentorship: "mentorship",
    romantic: "romantic",
    social: "social",
    supernatural: "supernatural",
  },
  diagnosticGroup: "relatives",
  familyTypeGroup: {
    adoptive_child_of: "children",
    adoptive_parent_of: "parents",
    ancestor_of: "relatives",
    biological_child_of: "children",
    biological_parent_of: "parents",
    descendant_of: "relatives",
    ex_spouse_of: "spouses",
    guardian_of: "guardianship",
    half_sibling_of: "siblings",
    relative_of: "relatives",
    sibling_of: "siblings",
    spouse_of: "spouses",
    step_child_of: "children",
    step_parent_of: "parents",
    step_sibling_of: "siblings",
    twin_of: "siblings",
    ward_of: "guardianship",
  },
  look: {
    children: { icon: Baby, tone: "family" },
    conflict: { icon: Swords, tone: "conflict" },
    custom: { icon: Tag, tone: "custom" },
    guardianship: { icon: Shield, tone: "family" },
    hierarchy: { icon: Castle, tone: "hierarchy" },
    masked: { icon: EyeOff, tone: "masked" },
    mentorship: { icon: GraduationCap, tone: "mentorship" },
    parents: { icon: UsersRound, tone: "family" },
    relatives: { icon: GitFork, tone: "family" },
    romantic: { icon: Heart, tone: "romantic" },
    siblings: { icon: Users, tone: "family" },
    social: { icon: Handshake, tone: "social" },
    spouses: { icon: HeartHandshake, tone: "family" },
    supernatural: { icon: Sparkles, tone: "supernatural" },
  },
  maskedGroup: "masked",
  order: [
    "parents",
    "children",
    "siblings",
    "spouses",
    "relatives",
    "guardianship",
    "romantic",
    "social",
    "conflict",
    "mentorship",
    "hierarchy",
    "supernatural",
    "custom",
    "masked",
  ],
};
