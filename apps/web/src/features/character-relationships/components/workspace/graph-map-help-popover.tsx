"use client";

import { CircleHelp } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const MAP_HELP_LINES = {
  network: ["help.depth", "help.filters", "help.click", "help.spoilers"],
  path: ["help.panel.steps.path.text", "help.spoilers"],
} as const;

export function GraphMapHelpPopover({ topic }: { topic: keyof typeof MAP_HELP_LINES }) {
  const t = useTranslations("relationships.workspace");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" type="button" variant="secondary">
          <CircleHelp aria-hidden />
          {t("help.trigger")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={t("help.title")}
        className="flex w-80 flex-col gap-2 text-sm"
      >
        <p className="font-medium">{t("help.title")}</p>
        {MAP_HELP_LINES[topic].map((line) => (
          <p className="text-muted-foreground" key={line}>
            {t(line)}
          </p>
        ))}
      </PopoverContent>
    </Popover>
  );
}
