"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FormSection } from "@/features/books";

import type { CharacterImpressionPreview } from "../model/character-impression-previews";

import { CharacterBookCover } from "./character-book-cover";

type CharacterImpressionPreviewsProps = {
  addAction: ReactNode;
  onOpenAll: () => void;
  onOpenBook: (bookId: string) => void;
  previews: readonly CharacterImpressionPreview[];
};

export function CharacterImpressionPreviews({
  addAction,
  onOpenAll,
  onOpenBook,
  previews,
}: CharacterImpressionPreviewsProps) {
  const t = useTranslations("characters.page.hub.impressions.overview");

  return (
    <FormSection action={addAction} icon="quote" title={t("title")}>
      {previews.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="flex flex-col">
          <ul className="flex flex-col divide-y divide-border">
            {previews.map((preview) => (
              <li className="py-1" key={preview.bookId}>
                <div className="group/impression relative -mx-2 flex min-w-0 items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-accent">
                  <CharacterBookCover
                    className="w-8 shrink-0"
                    cover={preview.book.cover}
                    seed={preview.book.id}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="min-w-0 font-sans text-base leading-snug font-semibold wrap-anywhere text-ink">
                      <button
                        className="w-full cursor-pointer text-left outline-hidden after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                        onClick={() => onOpenBook(preview.bookId)}
                        type="button"
                      >
                        <span className="sr-only">{t("previewIn")} </span>
                        <span className="line-clamp-2">{preview.book.title}</span>
                      </button>
                    </h3>
                    <p className="line-clamp-3 border-l-2 border-l-terracotta/60 pl-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">
                      {preview.text}
                    </p>
                  </div>
                  <UiIcon
                    className="mt-0.5 text-muted-foreground transition group-hover/impression:translate-x-0.5 group-hover/impression:text-foreground motion-reduce:transition-none"
                    name="chevron-right"
                    size={16}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="flex justify-center border-t border-border pt-3">
            <Button
              className="relative h-auto p-0 after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
              onClick={onOpenAll}
              size="sm"
              variant="link"
            >
              {t("all")}
              <UiIcon
                className="transition-transform group-hover/button:translate-x-0.5 motion-reduce:transition-none"
                name="arrow-right"
                size={14}
              />
            </Button>
          </div>
        </div>
      )}
    </FormSection>
  );
}
