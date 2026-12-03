"use client";

import { Route } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function GraphToolbarMoreActions({
  onOpenPath,
  triggerClassName,
}: {
  onOpenPath: () => void;
  triggerClassName: "size-10" | "size-11";
}) {
  const t = useTranslations("relationships.workspace");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("toolbar.more")}
          className={triggerClassName}
          data-graph-path-origin="toolbar"
          size="icon"
          type="button"
          variant="outline"
        >
          <UiIcon name="more" size={18} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuItem onSelect={onOpenPath}>
          <Route aria-hidden />
          {t("pathEntry")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
