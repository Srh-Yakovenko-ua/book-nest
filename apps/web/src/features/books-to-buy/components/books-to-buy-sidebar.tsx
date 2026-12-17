"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";

import { AttentionBlock } from "@/components/attention-block";
import { BookCoverFallback } from "@/components/book-cover-fallback";
import { SummaryError } from "@/components/summary-error";
import { MobilePageOverviewLink } from "@/components/ui/mobile-page-overview-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useLibraryBooks } from "@/features/books/api/use-books";
import { UnsetOwnershipDialog } from "@/features/books/components/unset-ownership-dialog";
import { unsetOwnershipParams } from "@/features/books/model/unset-ownership";
import { formatStorePrice } from "@/lib/format-price";

import type { WishlistBestOffer } from "../model/books-to-buy-derive";

const BEST_OFFERS_LIMIT = 3;
const UNSET_OWNERSHIP_ITEM_ID = "unset_ownership";

type BooksToBuySidebarProps = {
  bestOffers: Nullable<WishlistBestOffer[]>;
  isLoading: boolean;
};

type WishlistBestOffersBlockProps = {
  bestOffers: WishlistBestOffer[];
  isLoading: boolean;
};

export function BooksToBuySidebar({ bestOffers, isLoading }: BooksToBuySidebarProps) {
  const t = useTranslations("booksToBuy.sidebar");

  return (
    <aside
      aria-label={t("label")}
      className="flex flex-col gap-4 max-sm:hidden xl:sticky xl:top-6 xl:w-[19rem] xl:shrink-0"
    >
      <WishlistUnsetOwnershipBlock />

      {bestOffers === null ? null : (
        <WishlistBestOffersBlock bestOffers={bestOffers} isLoading={isLoading} />
      )}
    </aside>
  );
}

export function WishlistBestOffersBlock({ bestOffers, isLoading }: WishlistBestOffersBlockProps) {
  const t = useTranslations("booksToBuy.sidebar");

  return (
    <SidebarBlock title={t("bestOffers.title")}>
      {isLoading ? (
        <RowSkeleton rows={3} />
      ) : bestOffers.length === 0 ? (
        <EmptyText>{t("bestOffers.empty")}</EmptyText>
      ) : (
        <ul className="flex flex-col gap-1">
          {bestOffers.slice(0, BEST_OFFERS_LIMIT).map((offer) => (
            <BestOfferRow key={offer.bookId} offer={offer} />
          ))}
        </ul>
      )}
    </SidebarBlock>
  );
}

export function WishlistUnsetOwnershipBlock() {
  const t = useTranslations("booksToBuy.sidebar.attention");
  const [isDialogOpen, setDialogOpen] = useState(false);
  const unsetOwnership = useLibraryBooks(unsetOwnershipParams(""));
  const count = unsetOwnership.data?.pages[0]?.totalCount ?? 0;

  return (
    <>
      <SummaryError
        state={
          unsetOwnership.isLoadingError ? { onRetry: () => void unsetOwnership.refetch() } : null
        }
        title={t("error.title")}
      >
        <AttentionBlock
          activeId={isDialogOpen ? UNSET_OWNERSHIP_ITEM_ID : null}
          allClearLabel={t("allClear")}
          isLoading={unsetOwnership.isPending}
          items={
            count === 0
              ? []
              : [
                  {
                    caption: t("unsetOwnership.caption"),
                    detail: t("unsetOwnership.detail", { count }),
                    icon: "circle-slash",
                    id: UNSET_OWNERSHIP_ITEM_ID,
                    label: t("unsetOwnership.title"),
                    toneClass: "text-warning",
                  },
                ]
          }
          onSelect={() => setDialogOpen(true)}
          title={t("title")}
        />
      </SummaryError>
      <UnsetOwnershipDialog onOpenChange={setDialogOpen} open={isDialogOpen} />
    </>
  );
}

function BestOfferCover({ alt, seed, src }: { alt: string; seed: string; src: Nullable<string> }) {
  if (src === null) {
    return (
      <BookCoverFallback alt={alt} className="aspect-3/4 w-8 rounded-sm" seed={seed} sizes="32px" />
    );
  }

  return (
    <div className="relative aspect-[3/4] w-8 shrink-0 overflow-hidden rounded-sm bg-accent">
      <Image alt={alt} className="object-cover" fill sizes="32px" src={src} unoptimized />
    </div>
  );
}

function BestOfferRow({ offer }: { offer: WishlistBestOffer }) {
  const locale = useLocale();

  return (
    <li>
      <MobilePageOverviewLink
        className="group/offer flex items-center gap-2.5 rounded-md px-2 py-1.5 no-underline transition-colors hover:bg-secondary motion-reduce:transition-none"
        href={`/books/${offer.bookId}`}
      >
        <BestOfferCover alt={offer.title} seed={offer.bookId} src={offer.coverUrl} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-ink transition-colors group-hover/offer:text-primary">
            {offer.title}
          </span>
          {offer.storeName === null ? null : (
            <span className="truncate text-xs text-muted-foreground">{offer.storeName}</span>
          )}
        </div>
        <span className="shrink-0 text-xs font-semibold text-success tabular-nums">
          {formatStorePrice({ currency: offer.currency, locale, price: offer.price })}
        </span>
      </MobilePageOverviewLink>
    </li>
  );
}

function EmptyText({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

function RowSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, index) => (
        <div className="flex items-center justify-between gap-2" key={index}>
          <Skeleton className="h-3.5 w-1/2" />
          <Skeleton className="h-3.5 w-12" />
        </div>
      ))}
    </div>
  );
}

function SidebarBlock({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card">
      <h2 className="font-heading text-sm font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}
