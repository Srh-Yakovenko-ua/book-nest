"use client";

import type { TrashEntityType } from "@app/shared";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

type RecoveryTrashLinkProps = {
  entityType: TrashEntityType;
};

export function RecoveryTrashLink({ entityType }: RecoveryTrashLinkProps) {
  const t = useTranslations("common.recovery");

  return (
    <Button
      asChild
      className="ms-auto h-auto min-h-11 shrink-0 px-3 whitespace-normal"
      variant="outline"
    >
      <Link href={`/trash?type=${entityType}`}>{t("openTrash")}</Link>
    </Button>
  );
}
