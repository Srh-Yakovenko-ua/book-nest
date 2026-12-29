"use client";

import type { CustomListCard } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { useDuplicateListCommand } from "../model/use-duplicate-list-command";
import { ListManageMenuItems } from "./list-manage-menu-items";

type ListCardMenuProps = {
  list: CustomListCard;
  onDelete: () => void;
  onEdit: () => void;
};

export function ListCardMenu({ list, onDelete, onEdit }: ListCardMenuProps) {
  const t = useTranslations("lists.catalog.card");
  const duplicateList = useDuplicateListCommand(list.id);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("menu", { name: list.name })}
          className="size-8 rounded-lg border-[1.5px] border-border bg-card text-muted-foreground transition-all duration-[180ms] ease-out hover:border-brand hover:bg-accent hover:text-brand max-sm:touch-target dark:hover:bg-accent"
          loading={duplicateList.isPending}
          onClick={(event) => event.stopPropagation()}
          size="icon-sm"
          variant="ghost"
        >
          <UiIcon name="more" size={18} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <ListManageMenuItems
          isDuplicating={duplicateList.isPending}
          onDelete={onDelete}
          onDuplicate={duplicateList.duplicate}
          onEdit={onEdit}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
