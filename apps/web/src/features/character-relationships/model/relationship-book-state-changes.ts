import type { Nullable } from "@app/shared";

import type { RelationshipBookStateFormInput } from "./relationship-form-schema";

import { parseAudioPosition } from "./relationship-audio-position";
import { relationshipBookStateDefaults } from "./relationship-form-input";

type EffectiveBookState = Record<keyof RelationshipBookStateFormInput, EffectiveBookStateValue>;

type EffectiveBookStateValue = Nullable<boolean | number | string>;

export function bookStateChangedFrom({
  baseline,
  current,
}: {
  baseline: RelationshipBookStateFormInput;
  current: RelationshipBookStateFormInput;
}): boolean {
  const baselineValues = Object.values(toEffectiveBookState(baseline));
  return Object.values(toEffectiveBookState(current)).some(
    (value, index) => !Object.is(value, baselineValues[index]),
  );
}

export function bookStateChangedFromDefaults(current: RelationshipBookStateFormInput): boolean {
  return bookStateChangedFrom({ baseline: relationshipBookStateDefaults(null), current });
}

function toEffectiveAudio(value: string): Nullable<number | string> {
  const text = value.trim();
  if (text === "") return null;
  return parseAudioPosition(text) ?? text;
}

function toEffectiveBookState(state: RelationshipBookStateFormInput): EffectiveBookState {
  return {
    description: toEffectiveText(state.description),
    endedAudio: toEffectiveAudio(state.endedAudio),
    endedChapter: toEffectiveText(state.endedChapter),
    endedPage: state.endedPage,
    hideRelationshipAsSpoiler: state.hideRelationshipAsSpoiler,
    introducedAudio: toEffectiveAudio(state.introducedAudio),
    introducedChapter: toEffectiveText(state.introducedChapter),
    introducedPage: state.introducedPage,
    isDescriptionSpoiler: state.isDescriptionSpoiler,
    isTypeSpoiler: state.isTypeSpoiler,
    status: state.status,
  };
}

function toEffectiveText(value: string): Nullable<string> {
  const text = value.trim();
  return text === "" ? null : text;
}
