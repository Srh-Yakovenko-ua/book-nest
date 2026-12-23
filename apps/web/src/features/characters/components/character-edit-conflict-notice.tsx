"use client";

import { useTranslations } from "next-intl";
import { useId, useRef } from "react";

import {
  type EditConflictChoice,
  EditConflictRow,
  type EditConflictValues,
} from "@/components/edit-conflict-row";
import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { emptyToNull } from "@/lib/empty-to-null";
import { focusOnMount } from "@/lib/focus-on-mount";

import type { CharacterConflictGroup } from "../model/character-edit-conflict";
import type { CharacterEditScope, CharacterEditValues } from "../model/character-edit-form";

const LABEL_KEY = {
  aliases: "aliases",
  appearanceNotes: "appearanceNotes",
  attitude: "attitude",
  avatarMediaId: "mainAvatar",
  customGender: "gender",
  description: "bookDescription",
  displayName: "displayName",
  entityKind: "entityKind",
  firstAppearanceChapter: "firstAppearanceChapter",
  firstAppearanceNote: "firstAppearanceNote",
  firstAppearancePage: "firstAppearancePage",
  globalAttitude: "attitude",
  importance: "importance",
  isPovCharacter: "perspectiveGroup",
  name: "name",
  neutralDescription: "globalDescription",
  portraitIsSpoiler: "portrait",
  pronouns: "pronouns",
  roles: "roles",
  speciesId: "species",
  speciesOverrideId: "speciesInBook",
  status: "status",
} as const;

const TEXT_KEYS: ReadonlySet<string> = new Set([
  "appearanceNotes",
  "description",
  "displayName",
  "firstAppearanceChapter",
  "firstAppearanceNote",
  "firstAppearancePage",
  "name",
  "neutralDescription",
  "pronouns",
]);

type CharacterEditConflictNoticeProps = {
  current: CharacterEditValues;
  fresh: CharacterEditValues;
  groups: readonly CharacterConflictGroup[];
  onResolve: (resolution: { choice: EditConflictChoice; group: CharacterConflictGroup }) => void;
  recordHref: string;
  scope: CharacterEditScope;
};

export function CharacterEditConflictNotice({
  current,
  fresh,
  groups,
  onResolve,
  recordHref,
  scope,
}: CharacterEditConflictNoticeProps) {
  const t = useTranslations("books.editConflict");
  const tEdit = useTranslations("characters.edit");
  const tForm = useTranslations("characters.form");
  const tAliases = useTranslations("characters.aliases");
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  function labelOf(group: CharacterConflictGroup): string {
    const key = group.find(hasLabel);
    if (key === undefined) {
      return tEdit(scope === "global" ? "basicsGlobalGroup" : "basicsBookGroup");
    }
    const label = LABEL_KEY[key];
    if (label === "aliases") return tAliases(scope === "global" ? "globalTitle" : "bookTitle");
    if (label === "roles") return tForm("roles");
    return tEdit(label);
  }

  function textOf(values: CharacterEditValues, key: string): string {
    const value = new Map<string, unknown>(Object.entries(values[scope])).get(key);
    if (typeof value === "number") return String(value);
    return (typeof value === "string" ? emptyToNull(value) : null) ?? t("emptyValue");
  }

  function valuesOf(group: CharacterConflictGroup): EditConflictValues {
    const key = group.find((name) => TEXT_KEYS.has(name));
    if (key === undefined) return { kind: "unreadable" };
    const values = { current: textOf(fresh, key), mine: textOf(current, key) };
    return values.current === values.mine
      ? { kind: "unreadable" }
      : { ...values, kind: "readable" };
  }

  return (
    <Alert aria-labelledby={titleId} className="border-error bg-error-soft p-4" role="region">
      <UiIcon className="text-error" name="alert-circle" size={16} />
      <div className="col-start-2 flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2
            className="font-heading text-base font-medium text-foreground outline-none"
            id={titleId}
            ref={(element) => {
              titleRef.current = element;
              focusOnMount(element);
            }}
            tabIndex={-1}
          >
            {t("title")}
          </h2>
          <AlertDescription className="text-foreground">{t("description")}</AlertDescription>
        </div>
        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <EditConflictRow
              key={group.join()}
              label={labelOf(group)}
              onResolve={(choice) => {
                titleRef.current?.focus();
                onResolve({ choice, group });
              }}
              recordHref={recordHref}
              values={valuesOf(group)}
            />
          ))}
        </div>
      </div>
    </Alert>
  );
}

function hasLabel(key: string): key is keyof typeof LABEL_KEY {
  return Object.hasOwn(LABEL_KEY, key);
}
