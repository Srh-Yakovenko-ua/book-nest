"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { SelectionItemView } from "./selection-item";

import { useSelectionContext, useSelectionSummary } from "./selection-context";
import { SelectionItem } from "./selection-item";

const TITLE_KEY = { books: "books", shipments: "shipments" } as const;

const SELECTED_KEY = { books: "selectedBooks", shipments: "selectedShipments" } as const;

type SelectionReviewDialogProps = {
  itemOf: (id: string) => SelectionItemView;
  onClose: () => void;
  onLoadMore?: () => void;
};

export function SelectionReviewDialog({ itemOf, onClose, onLoadMore }: SelectionReviewDialogProps) {
  const t = useTranslations("common.bulkSelection.review");
  const tMode = useTranslations("common.bulkSelection.mode");
  const tCommon = useTranslations("common");
  const { store, unit } = useSelectionContext();
  const { loadedSelectedIds, outsideIds, selectedCount } = useSelectionSummary();
  const listsRef = useRef<HTMLDivElement>(null);

  function removeItem(id: string, index: number) {
    store.prune([id]);
    requestAnimationFrame(() => {
      const buttons = listsRef.current?.querySelectorAll<HTMLElement>("[data-review-remove]");
      (buttons?.[Math.min(index, buttons.length - 1)] ?? listsRef.current)?.focus();
    });
  }

  const groups = [
    {
      ids: loadedSelectedIds,
      label: t("loadedGroup", { count: loadedSelectedIds.length }),
      offset: 0,
    },
    {
      ids: outsideIds,
      label: t("outsideGroup", { count: outsideIds.length }),
      offset: loadedSelectedIds.length,
    },
  ].filter(({ ids }) => ids.length > 0);

  return (
    <FormDialogFrame
      description={tMode(SELECTED_KEY[unit], { count: selectedCount })}
      initialFocus={focusDialogContent}
      onRequestClose={onClose}
      open
      size="standard"
      title={t(TITLE_KEY[unit])}
    >
      <FormDialogBody>
        <div className="flex flex-col gap-4 outline-none" ref={listsRef} tabIndex={-1}>
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : null}
          {groups.map(({ ids, label, offset }) => (
            <section className="flex flex-col" key={label}>
              <h3 className="font-sans text-sm font-medium text-ink">{label}</h3>
              <ul>
                {ids.map((id, index) => {
                  const item = itemOf(id);
                  return (
                    <SelectionItem
                      action={
                        <Button
                          aria-label={
                            item.kind === "ready"
                              ? t("removeNamed", { name: item.title })
                              : t("remove")
                          }
                          className="size-11 shrink-0"
                          data-review-remove
                          onClick={() => removeItem(id, offset + index)}
                          size="icon"
                          variant="ghost"
                        >
                          <UiIcon aria-hidden name="x" size={16} />
                        </Button>
                      }
                      item={item}
                      key={id}
                    />
                  );
                })}
              </ul>
            </section>
          ))}
          {onLoadMore === undefined ? null : (
            <Button className="min-h-11 self-start" onClick={onLoadMore} variant="outline">
              {t("loadMore")}
            </Button>
          )}
        </div>
      </FormDialogBody>
      <div className="flex flex-wrap justify-between gap-2 border-t border-border px-4 py-3 sm:px-6">
        <Button
          className="min-h-11"
          disabled={selectedCount === 0}
          onClick={() => {
            store.clear();
            listsRef.current?.focus();
          }}
          variant="ghost"
        >
          {tMode("clear")}
        </Button>
        <Button className="min-h-11" onClick={onClose}>
          {tCommon("close")}
        </Button>
      </div>
    </FormDialogFrame>
  );
}
