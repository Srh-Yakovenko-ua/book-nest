"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { LIST_STALE_MONTHS } from "@app/shared";
import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";

import { AttentionBlock } from "@/components/attention-block";
import { UiIcon } from "@/components/icons";

import type { ListAttentionReason } from "../model/lists-query";

import { LIST_ATTENTION_REASONS } from "../model/lists-query";

type ListsAttentionBlockProps = {
  activeAttention: Nullable<ListAttentionReason>;
  attentionCounts: Record<ListAttentionReason, number> | undefined;
  onAttentionSelect: (reason: ListAttentionReason) => void;
};

const ATTENTION_ROW_META: Record<ListAttentionReason, { icon: UiIconName; toneClass: string }> = {
  empty: { icon: "book-x", toneClass: "text-destructive" },
  no_description: { icon: "file-warning", toneClass: "text-muted-foreground" },
  stale: { icon: "clock", toneClass: "text-warning" },
};

export function ListsAttentionBlock({
  activeAttention,
  attentionCounts,
  onAttentionSelect,
}: ListsAttentionBlockProps) {
  const tAttention = useTranslations("lists.catalog.attention");

  const items =
    attentionCounts === undefined
      ? []
      : LIST_ATTENTION_REASONS.filter((reason) => attentionCounts[reason] > 0).map((reason) => ({
          ...ATTENTION_ROW_META[reason],
          caption: tAttention(`${reason}.caption`),
          detail: tAttention(`${reason}.detail`, {
            count: attentionCounts[reason],
            months: LIST_STALE_MONTHS,
          }),
          id: reason,
          label: tAttention(`${reason}.title`),
        }));

  return (
    <AttentionBlock
      activeId={activeAttention}
      allClearLabel={tAttention("allClear")}
      isLoading={attentionCounts === undefined}
      items={items}
      onSelect={onAttentionSelect}
      title={tAttention("title")}
    />
  );
}

export function ListsSidebar({ children }: { children?: ReactNode }) {
  const tAttention = useTranslations("lists.catalog.attention");

  return (
    <aside
      aria-label={tAttention("title")}
      className="flex flex-col gap-4 max-sm:hidden xl:sticky xl:top-6 xl:w-[19rem] xl:shrink-0"
    >
      <ListsTipBlock />
      {children}
    </aside>
  );
}

export function ListsTipBlock() {
  const t = useTranslations("lists.catalog.sidebar");

  return (
    <section className="stat-card-branch flex flex-col gap-3 overflow-hidden rounded-xl border border-border bg-secondary/40 p-5">
      <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-ink">
        <UiIcon aria-hidden className="shrink-0 text-primary/60" name="bulb" size={20} />
        {t("tip.title")}
      </h2>
      <p className="font-heading text-sm leading-relaxed text-foreground-soft italic">
        {t("tip.text")}
      </p>
    </section>
  );
}
