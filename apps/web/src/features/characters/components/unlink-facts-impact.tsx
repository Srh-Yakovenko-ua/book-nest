"use client";

import type { BookCharacterUnlinkPreview } from "@app/shared";

import { useTranslations } from "next-intl";

const LOST_ROWS = [
  { key: "factCount", label: "lostFacts" },
  { key: "roleCount", label: "lostRoles" },
  { key: "aliasCount", label: "lostAliases" },
] as const satisfies readonly { key: keyof BookCharacterUnlinkPreview; label: string }[];

export function UnlinkImpact({ preview }: { preview: BookCharacterUnlinkPreview }) {
  const t = useTranslations("characters.unlink");
  const lostRows = LOST_ROWS.filter((row) => preview[row.key] > 0);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("lostIntro")}
        </span>
        {lostRows.length === 0 ? (
          <p className="text-foreground">{t("nothingLost")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-foreground">
            {lostRows.map((row) => (
              <li className="wrap-break-word" key={row.key}>
                {t(row.label, { count: preview[row.key] })}
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground">{t("hiddenScope")}</p>
      </div>
      <ul className="flex flex-col gap-1 text-foreground">
        <li>{t("characterKept")}</li>
        {preview.unlinkedNoteCount > 0 ? (
          <li>{t("notesKept", { count: preview.unlinkedNoteCount })}</li>
        ) : null}
        {preview.retainedRelationshipBookStateCount > 0 ? (
          <li>
            {t("relationshipDetailsKept", { count: preview.retainedRelationshipBookStateCount })}
          </li>
        ) : null}
      </ul>
      <p className="font-medium text-foreground">{t("irreversible")}</p>
    </div>
  );
}
