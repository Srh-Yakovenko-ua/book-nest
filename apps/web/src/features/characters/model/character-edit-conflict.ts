import type {
  CharacterEditScope,
  CharacterEditValues,
  EditableCharacterPatch,
} from "./character-edit-form";

import {
  ATOMIC_PATCH_KEYS,
  isSamePayload,
  toBookPatch,
  toBookUpdate,
  toGlobalPatch,
  toGlobalUpdate,
} from "./character-edit-form";

export type CharacterConflictGroup = readonly string[];

type ConflictSnapshots = {
  baseline: CharacterEditValues;
  current: CharacterEditValues;
  fresh: CharacterEditValues;
  maskedFields: readonly string[];
  scope: CharacterEditScope;
};

const FORM_KEY_BY_PAYLOAD_KEY: Readonly<Record<string, string>> = {
  globalAttitude: "attitude",
  speciesId: "species",
  speciesOverrideId: "speciesOverride",
};

const SPOILER_FLAG_SUFFIX = "IsSpoiler";

export function characterPatchOf({
  baseline,
  current,
  maskedFields,
  scope,
}: Omit<ConflictSnapshots, "fresh">): EditableCharacterPatch {
  return scope === "global"
    ? toGlobalPatch({ baseline: baseline.global, current: current.global, maskedFields })
    : toBookPatch({ baseline: baseline.book, current: current.book, maskedFields });
}

export function findCharacterConflicts({
  baseline,
  current,
  fresh,
  maskedFields,
  scope,
}: ConflictSnapshots): CharacterConflictGroup[] {
  const opened = payloadOf({ maskedFields, scope, values: baseline });
  const saved = payloadOf({ maskedFields, scope, values: fresh });
  const patch = new Map<string, unknown>(
    Object.entries(characterPatchOf({ baseline, current, maskedFields, scope })),
  );
  const atomicGroups: readonly CharacterConflictGroup[] = ATOMIC_PATCH_KEYS[scope];
  const driftedKeys = [...patch.keys()].filter(
    (key) =>
      !isSamePayload(saved.get(key), opened.get(key)) &&
      !isSamePayload(saved.get(key), patch.get(key)),
  );
  const groups = driftedKeys.map(
    (key) => atomicGroups.find((group) => group.includes(key)) ?? [key],
  );
  return [...new Set(groups)];
}

export function keepMyConflictValues({
  baseline,
  current,
  fresh,
  group,
  scope,
}: Omit<ConflictSnapshots, "maskedFields"> & {
  group: CharacterConflictGroup;
}): CharacterEditValues {
  const opened = new Map<string, unknown>(Object.entries(baseline[scope]));
  const mine = new Map<string, unknown>(Object.entries(current[scope]));
  const untouchedFlags = formKeysOf(group).filter(
    (key) => key.endsWith(SPOILER_FLAG_SUFFIX) && isSamePayload(mine.get(key), opened.get(key)),
  );
  return withFormKeys({ keys: untouchedFlags, scope, source: fresh, target: current });
}

export function takeSavedConflictValues({
  fresh,
  group,
  scope,
  target,
}: {
  fresh: CharacterEditValues;
  group: CharacterConflictGroup;
  scope: CharacterEditScope;
  target: CharacterEditValues;
}): CharacterEditValues {
  return withFormKeys({ keys: formKeysOf(group), scope, source: fresh, target });
}

function formKeysOf(group: CharacterConflictGroup): string[] {
  return group.map((key) => FORM_KEY_BY_PAYLOAD_KEY[key] ?? key);
}

function payloadOf({
  maskedFields,
  scope,
  values,
}: {
  maskedFields: readonly string[];
  scope: CharacterEditScope;
  values: CharacterEditValues;
}): Map<string, unknown> {
  return new Map<string, unknown>(
    Object.entries(
      scope === "global"
        ? toGlobalUpdate(values.global, maskedFields)
        : toBookUpdate(values.book, maskedFields),
    ),
  );
}

function pickInto<Values extends object>({
  keys,
  source,
  target,
}: {
  keys: readonly string[];
  source: Values;
  target: Values;
}): Values {
  return {
    ...target,
    ...Object.fromEntries(Object.entries(source).filter(([key]) => keys.includes(key))),
  };
}

function withFormKeys({
  keys,
  scope,
  source,
  target,
}: {
  keys: readonly string[];
  scope: CharacterEditScope;
  source: CharacterEditValues;
  target: CharacterEditValues;
}): CharacterEditValues {
  return scope === "global"
    ? { ...target, global: pickInto({ keys, source: source.global, target: target.global }) }
    : { ...target, book: pickInto({ keys, source: source.book, target: target.book }) };
}
