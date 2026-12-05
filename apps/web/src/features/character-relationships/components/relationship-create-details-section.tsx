"use client";

import type { ReactNode, Ref } from "react";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type RelationshipCreateDetailsSectionProps = {
  children: ReactNode;
  contentRef: Ref<HTMLDivElement>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function RelationshipCreateDetailsSection({
  children,
  contentRef,
  onOpenChange,
  open,
}: RelationshipCreateDetailsSectionProps) {
  const t = useTranslations("relationships.editor.details");

  return (
    <Collapsible
      className="flex min-w-0 flex-col gap-3 border-t border-border pt-3"
      onOpenChange={onOpenChange}
      open={open}
    >
      <CollapsibleTrigger asChild>
        <Button
          className="h-auto min-h-11 w-full justify-between gap-3 px-0 py-2 text-left hover:bg-transparent sm:min-h-10"
          type="button"
          variant="ghost"
        >
          <span className="flex min-w-0 flex-col items-start gap-0.5">
            <span>{t("section")}</span>
            {open ? null : (
              <span className="text-xs font-normal whitespace-normal text-muted-foreground">
                {t("hint")}
              </span>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className="text-muted-foreground transition-transform group-data-[state=open]/button:rotate-180 motion-reduce:transition-none"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex min-w-0 flex-col gap-5" ref={contentRef}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
