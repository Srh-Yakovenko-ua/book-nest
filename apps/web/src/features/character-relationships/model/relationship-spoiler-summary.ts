export type RelationshipSpoilerSummary =
  "description" | "none" | "type" | "typeAndDescription" | "wholeRelationship";

type RelationshipSpoilerFlags = {
  hideRelationshipAsSpoiler: boolean;
  isDescriptionSpoiler: boolean;
  isTypeSpoiler: boolean;
};

export function toRelationshipSpoilerSummary({
  hideRelationshipAsSpoiler,
  isDescriptionSpoiler,
  isTypeSpoiler,
}: RelationshipSpoilerFlags): RelationshipSpoilerSummary {
  if (hideRelationshipAsSpoiler) return "wholeRelationship";
  if (isTypeSpoiler && isDescriptionSpoiler) return "typeAndDescription";
  if (isTypeSpoiler) return "type";
  if (isDescriptionSpoiler) return "description";
  return "none";
}
