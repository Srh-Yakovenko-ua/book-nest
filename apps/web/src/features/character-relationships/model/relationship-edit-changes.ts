import type { FormState } from "react-hook-form";

import type { RelationshipFormInput } from "./relationship-form-schema";

const EDIT_BOOK_FIELDS: ReadonlySet<string> = new Set(["bookId", "bookState"]);

export function hasRelationshipEditGeneralChanges(
  dirtyFields: FormState<RelationshipFormInput>["dirtyFields"],
): boolean {
  return Object.entries(dirtyFields).some(
    ([field, isFieldDirty]) => !EDIT_BOOK_FIELDS.has(field) && isFieldDirty === true,
  );
}
