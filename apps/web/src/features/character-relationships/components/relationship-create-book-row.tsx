"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useIsTextClamped } from "@/hooks/use-is-text-clamped";
import { useTooltipPressToggle } from "@/hooks/use-tooltip-press-toggle";

import type { RelationshipFormErrors } from "../model/relationship-form-schema";

type RelationshipCreateBookRowProps = {
  error: RelationshipFormErrors["bookId"];
  label: string;
  title: string;
};

export function RelationshipCreateBookRow({ error, label, title }: RelationshipCreateBookRowProps) {
  const t = useTranslations("relationships.editor.book");
  const errorId = useId();
  const { isClamped, ref } = useIsTextClamped<HTMLSpanElement>(title);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-field px-3 py-2 text-sm">
        <UiIcon aria-hidden className="shrink-0 text-icon" name="book" size={16} />
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className="min-w-0 truncate font-medium text-foreground" ref={ref}>
          {title}
        </span>
        {isClamped ? <BookFullTitleTooltip label={t("showFullTitle")} title={title} /> : null}
      </div>
      <FieldError error={error} id={errorId} />
    </div>
  );
}

function BookFullTitleTooltip({ label, title }: { label: string; title: string }) {
  const pressToggle = useTooltipPressToggle();

  return (
    <Tooltip {...pressToggle.root}>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          className="relative text-muted-foreground after:absolute after:-inset-2.5"
          size="icon-xs"
          type="button"
          variant="ghost"
          {...pressToggle.trigger}
        >
          <UiIcon aria-hidden name="info" size={14} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">
        <span className="min-w-0 break-words">{title}</span>
      </TooltipContent>
    </Tooltip>
  );
}
