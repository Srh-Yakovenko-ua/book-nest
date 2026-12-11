import type { MediaView, NoteCharacterView, Nullable } from "@app/shared";

import { UKRAINIAN_COLLATION } from "../../../core/ukrainian-collation.js";
import { isMaskableSpoiler } from "../../characters/index.js";
import { emptyToNull } from "./note-fields.js";

export type NoteCharacterLinkPlan = {
  bookCharacterIdsToLink: string[];
  bookCharacterIdsToUnlink: string[];
  totalLinks: number;
};

export type NoteCharacterLinkSource<TAsset> = {
  bookCharacter: {
    bookId: string;
    character: { avatarMedia: Nullable<TAsset>; id: string; name: string; userId: string };
    displayName: Nullable<string>;
    displayNameIsSpoiler: boolean;
    portraitIsSpoiler: boolean;
    portraitMedia: Nullable<TAsset>;
    portraitMediaId: Nullable<string>;
  };
};

export type NoteCharacterSource<TAsset> = {
  bookId: Nullable<string>;
  characterLinks: NoteCharacterLinkSource<TAsset>[];
  userId: string;
};

export type NoteLinkedAppearance = {
  bookCharacterId: string;
  isAccessible: boolean;
};

export function hasLinkChanges(plan: NoteCharacterLinkPlan): boolean {
  return plan.bookCharacterIdsToLink.length > 0 || plan.bookCharacterIdsToUnlink.length > 0;
}

export function planNoteCharacterLinks({
  current,
  requestedBookCharacterIds,
}: {
  current: NoteLinkedAppearance[];
  requestedBookCharacterIds: string[];
}): NoteCharacterLinkPlan {
  const requested = new Set(requestedBookCharacterIds);
  const accessible = current.filter((link) => link.isAccessible);
  const accessibleIds = new Set(accessible.map((link) => link.bookCharacterId));
  const hiddenCount = current.length - accessible.length;

  return {
    bookCharacterIdsToLink: [...requested].filter((id) => !accessibleIds.has(id)),
    bookCharacterIdsToUnlink: [...accessibleIds].filter((id) => !requested.has(id)),
    totalLinks: hiddenCount + requested.size,
  };
}

export function toNoteCharacterViews<TAsset>({
  buildMedia,
  note,
}: {
  buildMedia: (asset: Nullable<TAsset>) => Nullable<MediaView>;
  note: NoteCharacterSource<TAsset>;
}): NoteCharacterView[] {
  if (note.bookId === null) {
    return [];
  }
  return note.characterLinks
    .map((link) => link.bookCharacter)
    .filter(
      (appearance) =>
        appearance.bookId === note.bookId && appearance.character.userId === note.userId,
    )
    .map((appearance) => ({
      avatar: buildMedia(appearance.character.avatarMedia),
      characterId: appearance.character.id,
      displayName: isMaskableSpoiler.displayName(appearance)
        ? null
        : emptyToNull(appearance.displayName),
      name: appearance.character.name,
      portrait: isMaskableSpoiler.portrait(appearance)
        ? null
        : buildMedia(appearance.portraitMedia),
    }))
    .sort(compareNoteCharacters);
}

function compareNoteCharacters(left: NoteCharacterView, right: NoteCharacterView): number {
  const byName = UKRAINIAN_COLLATION.compare(
    left.displayName ?? left.name,
    right.displayName ?? right.name,
  );
  return byName === 0 ? left.characterId.localeCompare(right.characterId) : byName;
}
