"use client";

import { LayoutGrid, List } from "lucide-react";
import { useTranslations } from "next-intl";

import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

import { COLLECTION_CONTROL_SIZE } from "./collection-control-size";

const COLLECTION_VIEWS = ["grid", "list"] as const;

export type CollectionView = (typeof COLLECTION_VIEWS)[number];

type CollectionViewSwitchProps = {
  className?: string;
  onChange: (value: CollectionView) => void;
  value: CollectionView;
};

export function CollectionViewSwitch({ className, onChange, value }: CollectionViewSwitchProps) {
  const t = useTranslations("common.collection.view");

  return (
    <Segmented
      className={cn(COLLECTION_CONTROL_SIZE.height, className)}
      label={t("label")}
      onValueChange={(next) => {
        const view = COLLECTION_VIEWS.find((candidate) => candidate === next);
        if (view !== undefined) onChange(view);
      }}
      options={[
        {
          icon: <LayoutGrid aria-hidden />,
          label: <span className={COLLECTION_CONTROL_SIZE.viewLabel}>{t("grid")}</span>,
          value: "grid",
        },
        {
          icon: <List aria-hidden />,
          label: <span className={COLLECTION_CONTROL_SIZE.viewLabel}>{t("list")}</span>,
          value: "list",
        },
      ]}
      size="collection"
      value={value}
    />
  );
}
