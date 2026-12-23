import type { EditBookGuardKey, Nullable } from "@app/shared";

import { EDIT_BOOK_GUARD_KEYS } from "@app/shared";

import type { BookEditValues } from "./book-edit-patch";
import type { CoverState } from "./cover-state";

import { listChangedGuardKeys } from "./book-edit-patch";

export type UploadedCover = { file: File; mediaId: string };

type BookFormCover = { state: CoverState; uploaded: Nullable<UploadedCover> };

type BookFormSnapshot = {
  baseline: BookEditValues;
  cover: BookFormCover;
  current: BookEditValues;
  hasTypedPublisher: boolean;
};

export function listChangedBookGroups({
  baseline,
  cover,
  current,
  hasTypedPublisher,
}: BookFormSnapshot): EditBookGuardKey[] {
  const changedKeys = new Set(listChangedGuardKeys({ baseline, current }));
  if (coverMediaIdOf(cover) !== (baseline.coverMediaId ?? null)) changedKeys.add("cover");
  if (hasTypedPublisher) changedKeys.add("publisher");
  return EDIT_BOOK_GUARD_KEYS.filter((guardKey) => changedKeys.has(guardKey));
}

function coverMediaIdOf({ state, uploaded }: BookFormCover): Nullable<string> | undefined {
  switch (state.kind) {
    case "existing":
      return state.media.id;
    case "selected":
      return uploaded?.file === state.file ? uploaded.mediaId : undefined;
    default:
      return null;
  }
}
