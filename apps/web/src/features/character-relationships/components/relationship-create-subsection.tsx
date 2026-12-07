"use client";

import type { ReactNode } from "react";

import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type RelationshipCreateSubsectionProps = {
  children: ReactNode;
  heading: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  summary?: string;
};

export function RelationshipCreateSubsection({
  children,
  heading,
  onOpenChange,
  open,
  summary,
}: RelationshipCreateSubsectionProps) {
  return (
    <Collapsible className="flex min-w-0 flex-col gap-2" onOpenChange={onOpenChange} open={open}>
      <h4>
        <CollapsibleTrigger asChild>
          <Button
            className="h-auto min-h-11 w-full justify-between gap-3 px-0 py-2 text-left hover:bg-transparent sm:min-h-10"
            type="button"
            variant="ghost"
          >
            <span className="flex min-w-0 flex-col items-start gap-0.5">
              <span>{heading}</span>
              {summary === undefined ? null : (
                <span className="text-xs font-normal whitespace-normal text-muted-foreground">
                  {summary}
                </span>
              )}
            </span>
            <ChevronDown
              aria-hidden
              className="text-muted-foreground transition-transform group-data-[state=open]/button:rotate-180 motion-reduce:transition-none"
            />
          </Button>
        </CollapsibleTrigger>
      </h4>
      <CollapsibleContent className="flex min-w-0 flex-col gap-4 pb-3">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
