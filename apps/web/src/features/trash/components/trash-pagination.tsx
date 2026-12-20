"use client";

import type { MouseEvent } from "react";

import { useTranslations } from "next-intl";

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

const PAGE_WINDOW = { fullUpTo: 7, sibling: 1 } as const;

type TrashPaginationProps = {
  onPageChange: (page: number) => void;
  page: number;
  pagesCount: number;
};

export function TrashPagination({ onPageChange, page, pagesCount }: TrashPaginationProps) {
  const t = useTranslations("trash.pagination");

  if (pagesCount <= 1) return null;

  const hasPrevious = page > 1;
  const hasNext = page < pagesCount;
  const goTo = (target: number) => (event: MouseEvent) => {
    event.preventDefault();
    if (target >= 1 && target <= pagesCount && target !== page) onPageChange(target);
  };

  return (
    <Pagination aria-label={t("label")}>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            aria-disabled={!hasPrevious}
            aria-label={t("previousLabel")}
            className={hasPrevious ? undefined : "pointer-events-none opacity-40"}
            href="#"
            onClick={goTo(page - 1)}
            text={t("previous")}
          />
        </PaginationItem>

        {pageItems({ page, pagesCount }).map((item, index) =>
          item === "gap" ? (
            <PaginationItem key={`gap-${index}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={item}>
              <PaginationLink
                aria-label={t("goToPage", { page: item })}
                href="#"
                isActive={item === page}
                onClick={goTo(item)}
              >
                {item}
              </PaginationLink>
            </PaginationItem>
          ),
        )}

        <PaginationItem>
          <PaginationNext
            aria-disabled={!hasNext}
            aria-label={t("nextLabel")}
            className={hasNext ? undefined : "pointer-events-none opacity-40"}
            href="#"
            onClick={goTo(page + 1)}
            text={t("next")}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

function pageItems({ page, pagesCount }: { page: number; pagesCount: number }): ("gap" | number)[] {
  if (pagesCount <= PAGE_WINDOW.fullUpTo) {
    return Array.from({ length: pagesCount }, (_, index) => index + 1);
  }

  const items: ("gap" | number)[] = [1];
  const start = Math.max(2, page - PAGE_WINDOW.sibling);
  const end = Math.min(pagesCount - 1, page + PAGE_WINDOW.sibling);

  if (start > 2) items.push("gap");
  for (let value = start; value <= end; value += 1) items.push(value);
  if (end < pagesCount - 1) items.push("gap");
  items.push(pagesCount);

  return items;
}
