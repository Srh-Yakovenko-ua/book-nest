"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";

type ListManageMenuItemsProps = {
  isDuplicating: boolean;
  onDelete: () => void;
  onDuplicate: () => void;
  onEdit: () => void;
};

export function ListManageMenuItems({
  isDuplicating,
  onDelete,
  onDuplicate,
  onEdit,
}: ListManageMenuItemsProps) {
  const t = useTranslations("lists.manage.menu");

  return (
    <>
      <DropdownMenuItem onSelect={onEdit}>
        <UiIcon name="edit" size={16} />
        {t("edit")}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={isDuplicating} onSelect={onDuplicate}>
        <UiIcon name="copy" size={16} />
        {t("duplicate")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onDelete} variant="destructive">
        <UiIcon name="trash" size={16} />
        {t("delete")}
      </DropdownMenuItem>
    </>
  );
}
