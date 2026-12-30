"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export type EditConflictChoice = "current" | "mine";

export type EditConflictValues =
  { current: string; kind: "readable"; mine: string } | { kind: "unreadable" };

type EditConflictRowProps = {
  label: string;
  onResolve: (choice: EditConflictChoice) => void;
  recordHref: string;
  values: EditConflictValues;
};

export function EditConflictRow({ label, onResolve, recordHref, values }: EditConflictRowProps) {
  const t = useTranslations("books.editConflict");
  const rowId = useId();
  const labelId = `${rowId}-label`;
  const currentId = `${rowId}-current`;
  const mineId = `${rowId}-mine`;
  const isReadable = values.kind === "readable";

  return (
    <div
      aria-labelledby={labelId}
      className="flex min-w-0 flex-col gap-3 rounded-md border border-border bg-card p-3"
      role="group"
    >
      <h3 className="font-sans text-sm font-medium text-foreground" id={labelId}>
        {label}
      </h3>
      {isReadable ? (
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{t("currentValue")}</dt>
            <dd
              className="max-h-48 overflow-y-auto text-sm wrap-break-word whitespace-pre-line text-foreground"
              id={currentId}
            >
              {values.current}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{t("myValue")}</dt>
            <dd
              className="max-h-48 overflow-y-auto text-sm wrap-break-word whitespace-pre-line text-foreground"
              id={mineId}
            >
              {values.mine}
            </dd>
          </div>
        </dl>
      ) : (
        <Link
          className="self-start text-sm text-primary underline underline-offset-4"
          href={recordHref}
          rel="noopener"
          target="_blank"
        >
          {t("review")}
        </Link>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          aria-describedby={isReadable ? currentId : labelId}
          className="max-sm:min-h-11"
          onClick={() => onResolve("current")}
          size="card"
          type="button"
          variant="outline"
        >
          {t("keepCurrent")}
        </Button>
        <Button
          aria-describedby={isReadable ? mineId : labelId}
          className="max-sm:min-h-11"
          onClick={() => onResolve("mine")}
          size="card"
          type="button"
          variant="outline"
        >
          {t("useMine")}
        </Button>
      </div>
    </div>
  );
}
