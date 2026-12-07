"use client";

import type { ReactNode } from "react";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type RelationshipCreateDetailsSectionProps = {
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function RelationshipCreateDetailsSection({
  children,
  onOpenChange,
  open,
}: RelationshipCreateDetailsSectionProps) {
  const t = useTranslations("relationships.editor.details");

  return (
    <Collapsible className="flex min-w-0 flex-col gap-1" onOpenChange={onOpenChange} open={open}>
      <h3>
        <CollapsibleTrigger asChild>
          <Button
            className="h-auto min-h-11 w-full justify-between gap-3 px-0 py-2 text-left font-semibold hover:bg-transparent sm:min-h-10"
            type="button"
            variant="ghost"
          >
            <span className="min-w-0 whitespace-normal">{t("section")}</span>
            <ChevronDown
              aria-hidden
              className="text-muted-foreground transition-transform group-data-[state=open]/button:rotate-180 motion-reduce:transition-none"
            />
          </Button>
        </CollapsibleTrigger>
      </h3>
      <CollapsibleContent className="flex min-w-0 flex-col gap-1">{children}</CollapsibleContent>
    </Collapsible>
  );
}
