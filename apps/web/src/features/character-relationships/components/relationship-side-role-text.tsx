"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

type RelationshipSideRoleTextProps = {
  name: string;
  role: Nullable<string>;
};

export function RelationshipSideRoleText({ name, role }: RelationshipSideRoleTextProps) {
  const t = useTranslations("relationships");

  if (role === null) return <span className="font-semibold wrap-anywhere text-ink">{name}</span>;

  return (
    <span className="wrap-anywhere">
      {t.rich("sideRole", {
        name,
        role,
        strong: (chunks) => <span className="font-semibold text-ink">{chunks}</span>,
      })}
    </span>
  );
}
