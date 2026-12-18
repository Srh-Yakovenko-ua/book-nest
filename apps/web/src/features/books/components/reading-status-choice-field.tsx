"use client";

import type { Nullable, ReadingStatus } from "@app/shared";

import { isInProgressReadingStatus, ReadingStatusSchema } from "@app/shared";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { readingStatuses } from "@/lib/book-status";

import type { ReadingStatusChoice } from "../model/reading-status-form";

import { StatusChipGroup } from "./status-chip-group";

type ReadingStatusChoiceFieldProps = {
  choice: ReadingStatusChoice;
  onChange: (status: ReadingStatus) => void;
  savedPage: Nullable<number>;
  status: ReadingStatus;
};

export function ReadingStatusChoiceField({
  choice,
  onChange,
  savedPage,
  status,
}: ReadingStatusChoiceFieldProps) {
  const t = useTranslations("books.details.reading.statusDialog");
  const tOptions = useTranslations("books.readingStatus.options");

  const isModeChosen = isInProgressReadingStatus(status);

  function selectStatus(next: string) {
    const parsed = ReadingStatusSchema.safeParse(next);
    if (parsed.success) onChange(parsed.data);
  }

  switch (choice) {
    case "any":
      return (
        <StatusChipGroup
          label={t("statusLabel")}
          onValueChange={selectStatus}
          options={readingStatuses.map((entry) => ({
            icon: <UiIcon name={entry.icon} size={16} />,
            label: tOptions(entry.value),
            value: entry.value,
          }))}
          value={status}
        />
      );
    case "fixed":
      return null;
    case "resumeMode":
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">{t("resumeMode")}</p>
          <StatusChipGroup
            label={t("resumeMode")}
            onValueChange={selectStatus}
            options={[
              { label: t("modes.reading"), value: "reading" },
              { label: t("modes.rereading"), value: "rereading" },
            ]}
            value={isModeChosen ? status : ""}
          />
          {isModeChosen ? null : (
            <p className="text-xs text-muted-foreground">{t("modeRequired")}</p>
          )}
        </div>
      );
    case "returnMode":
      return (
        <div className="flex flex-col gap-2">
          {savedPage === null ? null : (
            <p className="text-sm text-foreground">{t("lastPage", { page: savedPage })}</p>
          )}
          <p className="text-sm font-medium text-foreground">{t("returnMode")}</p>
          <StatusChipGroup
            label={t("returnMode")}
            onValueChange={selectStatus}
            options={[
              { label: t("modes.continue"), value: "reading" },
              { label: t("modes.restart"), value: "rereading" },
            ]}
            value={status}
          />
        </div>
      );
  }
}
